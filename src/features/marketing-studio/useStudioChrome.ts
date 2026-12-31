import { useLayoutEffect } from 'react';
import { useOptionalTheme } from '@/hooks/useTheme';
import styles from './StudioSwitcher.module.css';

// The OS theme can differ from the signed-in user's Studio theme. Safari and
// Chrome can select different theme-color tags, so keep all three in sync.
export function useStudioChrome(preview: boolean) {
  const theme = useOptionalTheme()?.theme;
  useLayoutEffect(() => {
    const root = document.documentElement;
    const dark = theme ? theme === 'dark' : root.classList.contains('dark');
    const surface = dark ? '#101012' : '#fffefb';
    const top = preview ? (dark ? '#322920' : '#fef3c7') : surface;
    const colors = Array.from(document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'),
      meta => ({ meta, original: meta.content }));
    root.classList.add(styles.chrome);
    root.style.setProperty('--studio-surface', surface);
    root.style.setProperty('--studio-top', top);
    colors.forEach(({ meta }) => { meta.content = top; });
    return () => {
      root.classList.remove(styles.chrome);
      root.style.removeProperty('--studio-surface');
      root.style.removeProperty('--studio-top');
      colors.forEach(({ meta, original }) => { meta.content = original; });
    };
  }, [theme, preview]);
}
