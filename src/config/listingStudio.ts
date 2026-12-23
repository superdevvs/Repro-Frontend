export const LISTING_STUDIO_WEBSITE_URL = 'https://reprophotos.com/listing-studio';
export const LISTING_STUDIO_CLIENT_PATH = '/marketing-studio/listing';
export const LISTING_STUDIO_EDITOR_SECTION = 'listing-studio';
export const FREE_EDITS_PATH = '/listing-studio/free-edits';

export function listingStudioManageHref({
  clientId, search = '', hash = '',
}: {
  clientId?: string;
  search?: string;
  hash?: string;
} = {}): string {
  const params = new URLSearchParams(search);
  const path = LISTING_STUDIO_CLIENT_PATH + '/manage' + (clientId ? '/' + encodeURIComponent(clientId) : '');
  const query = params.toString();
  return path + (query ? '?' + query : '') + hash;
}

// Verification redirects support this one campaign destination only.
export const listingStudioVerificationReturn = (path?: string) => path === FREE_EDITS_PATH ? FREE_EDITS_PATH : undefined;
