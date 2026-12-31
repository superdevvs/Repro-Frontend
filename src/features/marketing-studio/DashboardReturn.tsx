import { ChevronLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import s from './StudioSwitcher.module.css';

export function DashboardReturn() {
  return (
    <Link to="/dashboard" className={s.dashboard} aria-label="Back to dashboard" title="Back to dashboard">
      <ChevronLeft size={16} aria-hidden />
      <img src="/REPRO-HQ-icon.png" alt="" />
    </Link>
  );
}
