import type { ReactNode } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { Printer, Share2, House, Film, BookOpen } from 'lucide-react';
import styles from './StudioSwitcher.module.css';

export function StudioSwitcher({ label, children }: { label?: string; children?: ReactNode }) {
  const { pathname, search } = useLocation();
  const home = pathname === '/marketing-studio';
  const publications = new URLSearchParams(search).has('publications');
  return (
    <header className={styles.header}>
      <nav className={styles.switcher} aria-label="Marketing Studio">
        <Link
          to="/marketing-studio"
          aria-current={home && !publications ? 'page' : undefined}
          aria-label="Marketing Studio home"
          title="Marketing Studio home"
        >
          <House size={16} />
        </Link>
        <NavLink to="/marketing-studio/reel">
          <Film size={16} /> Reel templates
        </NavLink>
        <Link to="/marketing-studio?publications=1" aria-current={home && publications ? 'page' : undefined}>
          <BookOpen size={16} /> Slides &amp; books
        </Link>
        <NavLink to="/marketing-studio/social">
          <Share2 size={16} aria-hidden="true" />
          Social Media Studio
        </NavLink>
        <NavLink to="/marketing-studio/print">
          <Printer size={16} aria-hidden="true" />
          Print Studio
        </NavLink>
      </nav>
      {children && (
        <nav className={styles.tabs} aria-label={label}>
          {children}
        </nav>
      )}
    </header>
  );
}
