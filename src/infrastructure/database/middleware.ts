import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { buildCspHeader, generateCspNonce } from '@/infrastructure/security/csp'
import type { Database } from '@/types/supabase'

export async function updateSession(request: NextRequest) {
  // Não interceptar rotas internas da Vercel (SSO de Preview, Toolbar)
  if (request.nextUrl.pathname.startsWith('/_vercel')) {
    return NextResponse.next()
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  const nonce = generateCspNonce()
  const cspHeader = buildCspHeader({
    nonce,
    supabaseUrl,
    isDev: process.env.NODE_ENV === 'development',
  })

  const createRequestHeaders = () => {
    const requestHeaders = new Headers(request.headers)
    requestHeaders.set('x-nonce', nonce)
    requestHeaders.set('Content-Security-Policy', cspHeader)
    return requestHeaders
  }

  const withCsp = (response: NextResponse) => {
    response.headers.set('Content-Security-Policy', cspHeader)
    return response
  }

  const isAuthRoute = request.nextUrl.pathname.startsWith('/login')
  const isApiRoute = request.nextUrl.pathname.startsWith('/api')
  const isOfflineRoute = request.nextUrl.pathname === '/offline'

  // Fail-closed caso as Environment Variables de ambiente ainda não estejam disponíveis
  if (!supabaseUrl || !supabaseAnonKey) {
    console.error(
      'Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY in this Vercel environment/branch.'
    )
    if (isApiRoute) {
      return withCsp(NextResponse.json({ error: 'Serviço indisponível' }, { status: 503 }))
    }
    if (!isAuthRoute && !isOfflineRoute) {
      const url = request.nextUrl.clone()
      url.pathname = '/login'
      url.search = ''
      const redirectResponse = NextResponse.redirect(url)
      redirectResponse.headers.set('Content-Type', 'text/html; charset=utf-8')
      return withCsp(redirectResponse)
    }
    return withCsp(
      NextResponse.next({
        request: {
          headers: createRequestHeaders(),
        },
      })
    )
  }

  let supabaseResponse = withCsp(
    NextResponse.next({
      request: {
        headers: createRequestHeaders(),
      },
    })
  )

  const supabase = createServerClient<Database>(
    supabaseUrl,
    supabaseAnonKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = withCsp(
            NextResponse.next({
              request: {
                headers: createRequestHeaders(),
              },
            })
          )
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const { data: claimsData } = await supabase.auth.getClaims()
  const isAuthenticated = Boolean(claimsData?.claims?.sub)

  if (!isAuthenticated && !isAuthRoute && !isApiRoute && !isOfflineRoute) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.search = ''
    const redirectResponse = NextResponse.redirect(url)
    redirectResponse.headers.set('Content-Type', 'text/html; charset=utf-8')

    // Limpar cookies do Supabase se a sessão for inválida
    request.cookies.getAll().forEach((cookie) => {
      if (cookie.name.startsWith('sb-')) {
        redirectResponse.cookies.delete(cookie.name)
      }
    })

    return withCsp(redirectResponse)
  }

  if (isAuthenticated && isAuthRoute) {
    const url = request.nextUrl.clone()
    url.pathname = '/'
    url.search = ''
    const redirectResponse = NextResponse.redirect(url)
    redirectResponse.headers.set('Content-Type', 'text/html; charset=utf-8')
    supabaseResponse.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie)
    })
    return withCsp(redirectResponse)
  }

  return supabaseResponse
}
