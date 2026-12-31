import { Bookmark, ChevronRight, Layers, Printer, WandSparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import { LISTING_STUDIO_CLIENT_PATH } from '@/config/listingStudio';
import { useStudioPreview } from './StudioPreview';

export function StudioSaved({ listingId, className }: { listingId?: string; className?: string }) {
  const preview = useStudioPreview();
  if (preview) return null;
  const property = listingId ? '&listing=' + encodeURIComponent(listingId) : '';
  // Listing uses the media provider for the current shoot. A listing query would open the photo picker.
  const links = [
    [Layers, 'Social Studio', 'Posts and Reels', '/marketing-studio/social?view=home&tab=studio&saved=1' + property],
    [Printer, 'Print Studio', 'Print templates', '/marketing-studio/print?tab=Templates&saved=1' + property],
    [WandSparkles, 'Listing Studio', 'Photo edits', LISTING_STUDIO_CLIENT_PATH + '?saved=1'],
  ] as const;
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button type="button" className={className} aria-label="Open saved ideas" title="Saved">
          <Bookmark size={17} strokeWidth={1.75} /><span>Saved</span>
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-sm gap-2 rounded-2xl p-5">
        <DialogTitle>Saved</DialogTitle>
        <DialogDescription>Open your bookmarks in a studio.</DialogDescription>
        <div className="mt-1 grid gap-1">
          {links.map(([Icon, title, details, path]) => (
            <DialogClose asChild key={title}>
              <Link to={path} className="flex items-center gap-3 rounded-xl p-2.5 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-muted"><Icon size={18} /></span>
                <span className="flex-1 text-sm font-medium">{title}
                  <span className="block text-xs font-normal text-muted-foreground">{details}</span>
                </span>
                <ChevronRight size={16} className="text-muted-foreground" />
              </Link>
            </DialogClose>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
