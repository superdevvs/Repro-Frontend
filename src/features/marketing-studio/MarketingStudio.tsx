import { Navigate } from 'react-router-dom';
import { useAuth } from '@/components/auth/AuthProvider';
import { canOpenMarketing } from './printModel';
import { PrintStudio } from './PrintStudio';
import styles from './StudioSwitcher.module.css';

export default function MarketingStudio() {
  const { user, isImpersonating, role } = useAuth();
  if (!user?.id || !canOpenMarketing(role, isImpersonating, user.isActive))
    return <Navigate to="/dashboard" replace />;
  return (
    <div className={styles.page}>
      <PrintStudio key={user.id} scope={String(user.id)} agent={user.name || ''} />
    </div>
  );
}
