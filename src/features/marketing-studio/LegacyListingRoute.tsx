import { Navigate, useLocation, useParams } from 'react-router-dom';
import { LISTING_STUDIO_CLIENT_PATH, listingStudioManageHref } from '@/config/listingStudio';

export function LegacyListingRoute({ manage = false }: { manage?: boolean }) {
  const { search, hash } = useLocation();
  const { clientId } = useParams();
  return <Navigate replace to={manage
    ? listingStudioManageHref({ clientId, search, hash })
    : LISTING_STUDIO_CLIENT_PATH + search + hash} />;
}
