import { ArrowDown, ArrowUp } from 'lucide-react';
import { StudioImage } from '@/components/studio/v4/StudioImage';
import type { V4Media } from '@/components/studio/v4/types';
import type { VideoEffectPreset } from '@/features/studio-video/types';
import { handFinishedMap, mapNotice } from './continuous';
import type { Recipe } from './reelModel';
import { StaffSceneStrip } from './StaffRemix';
import { roomMismatch } from './takePhotos';

type GuideProps = {
  staff: boolean;
  templateId: number;
  propertyCheck?: string;
  inspected: number;
  available: number;
};

export function TakeRouteGuide({ staff, templateId, propertyCheck, inspected, available }: GuideProps) {
  const notes = (
    <>
      {propertyCheck && <p>{propertyCheck}</p>}
      {handFinishedMap(templateId) && <p>{mapNotice}</p>}
    </>
  );
  return staff ? (
    <details className="rs-staff-guide">
      <summary>Check the route</summary>
      {!!available && (
        <p>
          {inspected
            ? 'Robbie compared sharpness, light and similar views in ' +
              inspected +
              ' of ' +
              available +
              ' photos.'
            : 'Photo previews were unavailable for comparison. Robbie used names and selection order.'}{' '}
          Room matches use photo names. Check the scene before ordering.
        </p>
      )}
      <p>Check doorways, room order and lighting. Repeat a view for close-ups.</p>
      {notes}
    </details>
  ) : (
    <section className="rs-take-note">
      <strong>Continuous tour · 30s · 9:16</strong>
      <p>
        Robbie uses filenames to match rooms. Check that each photo leads naturally to the next.
        Repeat a view for close-ups.
      </p>
      {notes}
    </section>
  );
}

type Props = {
  recipe: Recipe;
  labels: string[];
  indices: number[];
  photos: V4Media[];
  choices: V4Media[];
  prompts: string[];
  selected: string[];
  ai: VideoEffectPreset[];
  hasHost: boolean;
  continuous: boolean;
  staff: boolean;
  locked: boolean;
  busy: boolean;
  currentScene: number;
  selectScene: (scene: number) => void;
  choosePhotos: () => void;
  assignPhoto: (index: number, photo: V4Media, from?: number) => void;
  onPreset: (index: number, slug: string) => void;
  onDirection: (index: number, direction: string) => void;
};

export function TakeScenes({
  recipe,
  labels,
  indices,
  photos,
  choices,
  prompts,
  selected,
  ai,
  hasHost,
  continuous,
  staff,
  locked,
  busy,
  currentScene,
  selectScene,
  choosePhotos,
  assignPhoto,
  onPreset,
  onDirection,
}: Props) {
  return (
    <>
      {staff && (
        <StaffSceneStrip
          recipe={recipe}
          labels={labels}
          photos={photos}
          prompts={prompts}
          scene={currentScene}
          disabled={busy}
          select={selectScene}
          choosePhotos={choosePhotos}
        />
      )}
      <div className={staff ? 'rs-staff-scenes' : 'rs-stack'}>
        {indices.map((i, j) => {
          const fx = ai.find((e) => e.slug === selected[i]);
          const mismatch = continuous && photos[j] && roomMismatch(recipe.shots[i], photos[j]);
          return (
            <div key={i} className="rs-box" hidden={staff && (i !== currentScene || !photos.length)}>
              <div className="rs-row">
                {photos[j] && (
                  <StudioImage loading="eager" width="60" src={photos[j].thumbnailUrl} alt={photos[j].name} />
                )}
                <b>
                  {staff ? (
                    <>
                      {recipe.shots[i].line || 'Untitled scene'}
                      {labels[i] && <small>{labels[i]}</small>}
                    </>
                  ) : (
                    <>
                      {i + 1} · {recipe.shots[i].line || 'Untitled shot'}
                      {labels[i] ? ' · ' + labels[i] : ''}
                      {continuous && ' · ' + recipe.shots[i].sec + 's'}
                    </>
                  )}
                </b>
                {photos.length > 1 && (
                  <span className="rs-take-order">
                    <button
                      aria-label={'Move photo ' + (j + 1) + ' earlier'}
                      disabled={busy || !j}
                      onClick={() => assignPhoto(j, photos[j - 1], j - 1)}
                    >
                      <ArrowUp size={15} />
                    </button>
                    <button
                      aria-label={'Move photo ' + (j + 1) + ' later'}
                      disabled={busy || j === photos.length - 1}
                      onClick={() => assignPhoto(j, photos[j + 1], j + 1)}
                    >
                      <ArrowDown size={15} />
                    </button>
                  </span>
                )}
              </div>
              {photos[j] && choices.some((p) => p.id === photos[j].id) && choices.length > 1 && (
                <select
                  aria-label={'Photo for shot ' + (i + 1)}
                  disabled={busy}
                  value={photos[j].id}
                  onChange={(e) =>
                    assignPhoto(
                      j,
                      choices.find((p) => p.id === e.target.value),
                    )
                  }
                >
                  {choices.map((photo) => {
                    const slot = photos.findIndex((p) => p.id === photo.id);
                    return (
                      <option key={photo.id} value={photo.id}>
                        {photo.name}
                        {slot >= 0 && slot !== j
                          ? (continuous ? ' · Also in scene ' : ' · Swap with shot ') + (slot + 1)
                          : ''}
                      </option>
                    );
                  })}
                </select>
              )}
              {mismatch && <p className="rs-take-note">{mismatch}</p>}
              {!hasHost && !continuous && (
                <select
                  disabled={busy}
                  aria-label={'Motion for shot ' + (i + 1)}
                  value={selected[i] || ''}
                  onChange={(e) => onPreset(i, e.target.value)}
                >
                  <option value="">Custom camera direction</option>
                  {ai.map((e) => (
                    <option key={e.slug} value={e.slug}>
                      {e.name}
                    </option>
                  ))}
                </select>
              )}
              {fx && !hasHost && !continuous ? (
                <p>
                  {fx.sourceHint || fx.description} {fx.illustrative ? 'Label as a visualization.' : ''}
                </p>
              ) : (
                <>
                  {staff && <span className="rs-staff-direction">Scene prompt &amp; camera direction</span>}
                  <textarea
                    aria-label={'Direction for shot ' + (i + 1)}
                    disabled={busy}
                    value={prompts[i]}
                    maxLength={300}
                    rows={2}
                    onChange={(e) => onDirection(i, e.target.value)}
                  />
                </>
              )}
            </div>
          );
        })}
      </div>
      {!staff && !locked && (
        <p>
          {continuous
            ? 'Muse 2 will create one continuous video with natural sound. You can trim each scene and edit its caption in the timeline.'
            : 'Each take is 5 seconds and generated separately.'}{' '}
          Review the total before starting.
        </p>
      )}
    </>
  );
}
