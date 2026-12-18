import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { PublicTourPhotoRenditions, TourEnhancement } from './publicTourData';
import { publicTourImageSource } from './shared/publicTourImage';
import { PublicPhotoDisclosure } from './shared/PublicPhotoDisclosure';
import { restrictedVideoProps } from './videoControlRestrictions';

export function DigitalEnhancements({ groups = [], renditions }: {
  groups?: TourEnhancement[];
  renditions: PublicTourPhotoRenditions;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [active, setActive] = useState<{ label: string; index: number }>();
  if (!groups.length) return null;
  const group = groups.find(item => item.label === active?.label);
  const photo = group && active && group.photos[active.index];
  function move(delta: number) {
    if (!group || !active) return;
    setActive({ label: group.label, index: (active.index + delta + group.photos.length) % group.photos.length });
  }
  return (
    <section aria-label="Digital Enhancements" className="mx-auto my-12 max-w-6xl px-6">
      <h2 className="text-2xl font-bold">Digital Enhancements</h2>
      {groups.map(({ label, photos, videos }) => (
        <div key={label} className="mt-7">
          <div className="mb-4 flex items-center gap-4">
            <h3 className="text-lg font-semibold">{label}</h3>
            <hr className="flex-1 border-current opacity-25" />
            <span className="text-sm tabular-nums opacity-70">{photos.length + videos.length}</span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(300px,1fr))]">
            {photos.map((url, index) => (
              <button type="button" className="group relative overflow-hidden rounded-xl" key={url} onClick={() => {
                setActive({ label, index });
                dialog.current?.showModal();
              }}>
                <img className="aspect-[3/2] w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  src={publicTourImageSource(url, 'web', renditions)} alt={label + ' ' + (index + 1)} loading="lazy" />
                <PublicPhotoDisclosure photo={url} renditions={renditions} />
              </button>
            ))}
            {videos.map((url, index) => (
              <video key={url} src={url} aria-label={label + ' video ' + (index + 1)} controls playsInline
                {...restrictedVideoProps} preload="metadata" className="aspect-[3/2] w-full rounded-xl bg-black object-contain" />
            ))}
          </div>
        </div>
      ))}
      <dialog ref={dialog} aria-label="Enhanced photo viewer" className="m-auto max-w-[96vw] bg-transparent text-white backdrop:bg-black/95"
        onClose={() => setActive(undefined)} onKeyDown={event => {
          if (event.key === 'ArrowLeft') move(-1);
          if (event.key === 'ArrowRight') move(1);
        }}>
        {group && active && photo && <>
          <div className="relative">
            <img src={photo} alt={group.label} className="max-h-[78vh] max-w-[94vw] object-contain" />
            <PublicPhotoDisclosure photo={photo} renditions={renditions} />
          </div>
          <div className="flex items-center justify-center gap-3 py-2">
            <button type="button" className="p-2" aria-label="Previous enhancement" onClick={() => move(-1)}><ChevronLeft /></button>
            <span className="text-sm">{group.label} · {active.index + 1} / {group.photos.length}</span>
            <button type="button" className="p-2" aria-label="Next enhancement" onClick={() => move(1)}><ChevronRight /></button>
            <button type="button" className="p-2" aria-label="Close viewer" onClick={() => dialog.current?.close()}><X /></button>
          </div>
        </>}
      </dialog>
    </section>
  );
}
