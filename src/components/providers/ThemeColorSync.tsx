'use client';

import { useEffect } from 'react';
import { useTheme } from 'next-themes';

const LIGHT_THEME_COLOR = '#F9FAFB';
const DARK_THEME_COLOR = '#111827';

/**
 * Synchronizes <meta name="theme-color"> with the active next-themes resolved theme
 * so mobile browser chrome and PWA status bars match manual theme toggles.
 */
export function ThemeColorSync() {
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    if (!resolvedTheme) return;

    const targetColor = resolvedTheme === 'dark' ? DARK_THEME_COLOR : LIGHT_THEME_COLOR;
    const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');

    if (metas.length > 0) {
      metas.forEach((meta) => {
        meta.setAttribute('content', targetColor);
      });
    } else {
      const meta = document.createElement('meta');
      meta.setAttribute('name', 'theme-color');
      meta.setAttribute('content', targetColor);
      document.head.appendChild(meta);
    }
  }, [resolvedTheme]);

  return null;
}
