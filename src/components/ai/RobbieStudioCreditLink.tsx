import { Coins } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/components/auth/AuthProvider';
import { Button } from '@/components/ui/button';
import { listingStudioManageHref } from '@/config/listingStudio';
import { studioBillingRole } from '@/lib/studioBillingAccess';

export function RobbieStudioCreditLink() {
  const { user, isImpersonating } = useAuth();
  if (!user || isImpersonating || user.isActive === false || studioBillingRole(user.role) !== 'superadmin') return null;
  return <Button asChild variant="outline" className="min-h-11 rounded-full px-5">
    <Link to={listingStudioManageHref({ search: 'tab=credits' })}><Coins className="mr-2 h-4 w-4" aria-hidden="true" />Listing Studio</Link>
  </Button>;
}
