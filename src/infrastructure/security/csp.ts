export interface BuildCspHeaderOptions {
  nonce: string;
  supabaseUrl?: string;
  isDev?: boolean;
}

/**
 * Generates a per-request cryptographic nonce encoded as Base64.
 * Compatible with both Edge Runtime and Node.js runtimes.
 */
export function generateCspNonce(): string {
  const uuid = crypto.randomUUID();
  if (typeof btoa === 'function') {
    return btoa(uuid);
  }
  return Buffer.from(uuid, 'utf-8').toString('base64');
}

function sanitizeNonce(nonce: string): string {
  return nonce.replace(/[^A-Za-z0-9+/=_-]/g, '');
}

function parseSupabaseOrigins(supabaseUrl?: string): {
  httpOrigin: string;
  wsOrigin: string;
} {
  if (!supabaseUrl) {
    return { httpOrigin: '', wsOrigin: '' };
  }

  try {
    const parsed = new URL(supabaseUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { httpOrigin: '', wsOrigin: '' };
    }
    const wsProtocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    return {
      httpOrigin: parsed.origin,
      wsOrigin: `${wsProtocol}//${parsed.host}`,
    };
  } catch {
    return { httpOrigin: '', wsOrigin: '' };
  }
}

/**
 * Builds a strict, per-request nonce-based Content-Security-Policy header value.
 */
export function buildCspHeader({
  nonce,
  supabaseUrl,
  isDev = false,
}: BuildCspHeaderOptions): string {
  const safeNonce = sanitizeNonce(nonce);
  const { httpOrigin: supabaseOrigin, wsOrigin: supabaseWsOrigin } =
    parseSupabaseOrigins(supabaseUrl);

  const scriptSrc = [
    "'self'",
    `'nonce-${safeNonce}'`,
    "'strict-dynamic'",
    ...(isDev ? ["'unsafe-eval'"] : []),
  ].join(' ');

  const imgSrc = ["'self'", 'blob:', 'data:', ...(supabaseOrigin ? [supabaseOrigin] : [])].join(
    ' '
  );

  const connectSrc = [
    "'self'",
    ...(supabaseOrigin ? [supabaseOrigin] : []),
    ...(supabaseWsOrigin ? [supabaseWsOrigin] : []),
    'https://viacep.com.br',
    'https://cep.awesomeapi.com.br',
  ].join(' ');

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src ${imgSrc}`,
    "font-src 'self' data:",
    `connect-src ${connectSrc}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
    ...(!isDev ? ['upgrade-insecure-requests'] : []),
  ];

  return directives.join('; ');
}
