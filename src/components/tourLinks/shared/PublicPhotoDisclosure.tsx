import type { PublicTourPhotoRenditions } from '../publicTourData';

export function PublicPhotoDisclosure({ photo, renditions }: { photo: string | undefined; renditions?: PublicTourPhotoRenditions }) {
  const label = photo && renditions?.[photo]?.disclosure;
  if (!label) return null;
  return <span className="pointer-events-none absolute top-3 left-3 z-10 rounded bg-black/75 px-2 py-1 text-xs font-medium leading-none text-white">{label}</span>;
}
