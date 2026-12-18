import { Navigate } from 'react-router-dom';
import { useAuth } from '@/components/auth/AuthProvider';
import { canOpenMarketing } from './printModel';
import { PrintStudio } from './PrintStudio';

export default function MarketingStudio() {
  const { user, isImpersonating, role } = useAuth();
  if (!user?.id || !canOpenMarketing(role, isImpersonating, user.isActive))
    return <Navigate to="/dashboard" replace />;
  return (
    <div className="mx-auto w-full max-w-[1480px] space-y-4">
      <div className="flex items-center gap-3 text-sm">
        <span className="text-muted-foreground">Marketing Studio</span>
        <span aria-hidden="true">/</span>
        <strong>Print Studio</strong>
      </div>
      <PrintStudio key={user.id} scope={String(user.id)} agent={user.name || ''} />
    </div>
  );
}
