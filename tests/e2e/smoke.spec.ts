import { expect, test } from '@playwright/test';

test.describe('HubVet smoke checks', () => {
  test('renders login page with strict CSP nonce and no horizontal overflow', async ({ page }) => {
    const response = await page.goto('/login', { waitUntil: 'networkidle' });
    expect(response).not.toBeNull();
    expect(response?.status()).toBe(200);

    const csp = response?.headers()['content-security-policy'] ?? '';
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("'strict-dynamic'");
    expect(csp).toMatch(/'nonce-[A-Za-z0-9+/=_-]+'/);
    expect(csp).toContain("object-src 'none'");
    expect(response?.headers()['x-content-type-options']).toBe('nosniff');
    expect(response?.headers()['x-frame-options']).toBe('SAMEORIGIN');

    await expect(page.getByRole('heading', { name: 'HubVet', level: 1 })).toBeVisible();
    await expect(page.getByLabel('E-mail')).toBeVisible();
    await expect(page.getByLabel('Senha')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible();

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasHorizontalOverflow).toBe(false);
  });

  test('redirects unauthenticated requests on home to /login', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible();
  });

  test('serves /offline fallback without authentication and valid PWA manifest', async ({
    page,
    request,
  }) => {
    const offlineResponse = await page.goto('/offline');
    expect(offlineResponse).not.toBeNull();
    expect(offlineResponse?.status()).toBe(200);
    await expect(page).toHaveURL(/\/offline$/);
    await expect(page.locator('main#main-content')).toBeVisible();

    const manifestResponse = await request.get('/manifest.json');
    expect(manifestResponse.status()).toBe(200);
    const manifest = (await manifestResponse.json()) as {
      name?: string;
      theme_color?: string;
      icons?: unknown[];
    };
    expect(manifest.theme_color).toBe('#C22756');
    expect(Array.isArray(manifest.icons)).toBe(true);
  });
});
