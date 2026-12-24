import { Outlet } from 'react-router-dom';
import { StudioMediaProvider } from './media';

export default function MarketingMediaLayout() {
  return (
    <StudioMediaProvider>
      <Outlet />
    </StudioMediaProvider>
  );
}
