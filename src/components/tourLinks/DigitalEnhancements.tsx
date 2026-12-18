import styles from './DigitalEnhancements.module.css';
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
    <section aria-label="Digital Enhancements" className={styles.section}>
      <h2 className={styles.title}>Digital Enhancements</h2>
      {groups.map(({ label, photos, videos }) => (
        <div key={label} className={styles.category}>
          <div className={styles.heading}>
            <h3 className={styles.label}>{label}</h3>
            <hr className={styles.rule} />
            <span className={styles.count}>{photos.length + videos.length}</span>
          </div>
          <div className={styles.tiles}>
            {photos.map((url, index) => (
              <button type="button" className={styles.tile} key={url} onClick={() => {
                setActive({ label, index });
                dialog.current?.showModal();
              }}>
                <img className={styles.image}
                  src={publicTourImageSource(url, 'web', renditions)} alt={label + ' ' + (index + 1)} loading="lazy" />
                <PublicPhotoDisclosure photo={url} renditions={renditions} />
              </button>
            ))}
            {videos.map((url, index) => (
              <video key={url} src={url} aria-label={label + ' video ' + (index + 1)} controls playsInline
                {...restrictedVideoProps} preload="metadata" className={styles.video} />
            ))}
          </div>
        </div>
      ))}
      <dialog ref={dialog} aria-label="Enhanced photo viewer" className={styles.viewer}
        onClose={() => setActive(undefined)} onKeyDown={event => {
          if (event.key === 'ArrowLeft') move(-1);
          if (event.key === 'ArrowRight') move(1);
        }}>
        {group && active && photo && <>
          <div className={styles.frame}>
            <img src={photo} alt={group.label} className={styles.full} />
            <PublicPhotoDisclosure photo={photo} renditions={renditions} />
          </div>
          <div className={styles.controls}>
            <button type="button" className={styles.action} aria-label="Previous enhancement" onClick={() => move(-1)}><ChevronLeft /></button>
            <span className={styles.caption}>{group.label} · {active.index + 1} / {group.photos.length}</span>
            <button type="button" className={styles.action} aria-label="Next enhancement" onClick={() => move(1)}><ChevronRight /></button>
            <button type="button" className={styles.action} aria-label="Close viewer" onClick={() => dialog.current?.close()}><X /></button>
          </div>
        </>}
      </dialog>
    </section>
  );
}
