import { useEffect, useRef } from 'react';
import { Check, ChevronLeft, ChevronRight, ImagePlus } from 'lucide-react';
import { StudioImage } from '@/components/studio/v4/StudioImage';
import type { V4Media, V4Workspace } from '@/components/studio/v4/types';
import { startAt, type Recipe } from './reelModel';
import './staffRemix.css';

const stages = ['Scenes', 'Review', 'Generate', 'Edit'];

export function StaffJourney({ job, ready }: { job?: V4Workspace; ready: boolean }) {
  const step = !job ? 0 : job.status === 'draft' ? 1 : ready ? 3 : 2;
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const dialog = list.current?.parentElement;
    if (dialog) dialog.scrollTop = 0;
  }, [step]);
  return (
    <ol ref={list} className="rs-staff-steps" aria-label="Reel workflow">
      {stages.map((label, i) => (
        <li key={label} aria-current={step === i ? 'step' : undefined} data-done={step > i}>
          <span aria-hidden="true">{step > i ? <Check /> : i + 1}</span>
          {label}
        </li>
      ))}
    </ol>
  );
}

type OrderProps = {
  recipe: Recipe;
  labels: string[];
  photos: V4Media[];
  prompts: string[];
  scene: number;
  disabled: boolean;
  select: (index: number) => void;
  choosePhotos: () => void;
};

export function StaffSceneStrip({
  recipe,
  labels,
  photos,
  prompts,
  scene,
  disabled,
  select,
  choosePhotos,
}: OrderProps) {
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = strip.current;
    const target = row?.children[scene] as HTMLElement | undefined;
    if (!row || !target) return;
    const item = target.getBoundingClientRect();
    const rail = row.getBoundingClientRect();
    if (item.right > rail.right - 3) row.scrollLeft += item.right - rail.right + 3;
    else if (item.left < rail.left + 3) row.scrollLeft -= rail.left - item.left + 3;
  }, [scene]);
  const shot = recipe.shots[scene];
  const time = (i: number) => Number(startAt(recipe, i).toFixed(2));
  return (
    <section className="rs-staff-route" aria-label="Scene order">
      <div
        ref={strip}
        className="rs-staff-strip"
        role="group"
        aria-label="Choose a scene to change its photo or direction"
      >
        {recipe.shots.map((s, i) => {
          const image = photos[i];
          const issue = !image ? 'Choose photos' : !prompts[i]?.trim() ? 'Add camera direction' : '';
          return (
            <button
              type="button"
              key={i}
              aria-label={['Scene ' + (i + 1), labels[i] || s.line, s.sec + ' seconds', image?.name, issue]
                .filter(Boolean)
                .join(', ')}
              aria-pressed={scene === i}
              disabled={disabled}
              onClick={() => {
                select(i);
                if (!image) choosePhotos();
              }}
            >
              {image ? <StudioImage src={image.thumbnailUrl} alt="" /> : <ImagePlus />}
              <span>{i + 1}</span>
              {image && issue && <b>!</b>}
            </button>
          );
        })}
      </div>
      {photos.length > 0 && (
        <div className="rs-staff-time" aria-live="polite">
          <button
            type="button"
            aria-label="Previous scene"
            disabled={disabled || scene === 0}
            onClick={() => select(scene - 1)}
          >
            <ChevronLeft />
          </button>
          <div>
            <strong>
              Scene {scene + 1} of {recipe.shots.length}
            </strong>
            <span>
              {time(scene)}–{time(scene + 1)}s · {shot.sec}s
            </span>
          </div>
          <button
            type="button"
            aria-label="Next scene"
            disabled={disabled || scene === recipe.shots.length - 1}
            onClick={() => select(scene + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </section>
  );
}
