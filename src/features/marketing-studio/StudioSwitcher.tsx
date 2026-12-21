import { NavLink } from 'react-router-dom';
import { Printer, Share2 } from 'lucide-react';
import styles from './StudioSwitcher.module.css';

export function StudioSwitcher() {
  return (
    <nav className={styles.switcher} aria-label="Marketing Studio">
      <NavLink to="/marketing-studio/social">
        <Share2 size={16} aria-hidden="true" />
        Social Media Studio
      </NavLink>
      <NavLink to="/marketing-studio/print">
        <Printer size={16} aria-hidden="true" />
        Print Studio
      </NavLink>
    </nav>
  );
}
