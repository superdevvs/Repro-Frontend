// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useStudioChrome } from './useStudioChrome';

const preferences = vi.hoisted(() => ({ theme: 'dark' }));
vi.mock('@/hooks/useTheme', () => ({ useOptionalTheme: () => preferences }));

it('matches Studio, preview and OS-specific browser colors, then restores the dashboard on exit', () => {
  const root = document.documentElement;
  const metas = ['', '(prefers-color-scheme: light)', '(prefers-color-scheme: dark)'].map((media, index) => {
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.media = media;
    meta.content = ['#060a0e', '#ffffff', '#000000'][index];
    document.head.appendChild(meta);
    return meta;
  });
  const check = (color: string) => {
    expect(root.style.getPropertyValue('--studio-top')).toBe(color);
    expect(metas.map(meta => meta.content)).toEqual([color, color, color]);
  };
  try {
    const { rerender, unmount } = renderHook((preview: boolean) => useStudioChrome(preview), { initialProps: false });
    check('#101012');
    preferences.theme = 'light';
    rerender(false);
    check('#fffefb');
    rerender(true);
    check('#fef3c7');
    expect(root.style.getPropertyValue('--studio-surface')).toBe('#fffefb');
    unmount();
    expect(root.style.getPropertyValue('--studio-top')).toBe('');
    expect(root.style.getPropertyValue('--studio-surface')).toBe('');
    expect(metas.map(meta => meta.content)).toEqual(['#060a0e', '#ffffff', '#000000']);
  } finally {
    metas.forEach(meta => meta.remove());
  }
});
