import { StudioImage } from '@/components/studio/v4/StudioImage';
import type { V4Workspace } from '@/components/studio/v4/types';

export function TakeReview({ job }: { job: V4Workspace }) {
  const tour = job.config.timeline.continuousReel;
  const clips = job.config.timeline.variants[0].clips;
  return (
    <details className="rs-take-review" open={tour ? true : undefined}>
      <summary>
        Review {clips.length} {clips.length === 1 ? 'scene' : 'scenes'} and camera directions
      </summary>
      {tour?.hideCaptions && <p>Captions are off. You can turn them on in the editor.</p>}
      <ol>
        {clips.map((clip, i) => {
          const photo = job.media.find((item) => item.id === clip.mediaId);
          const direction =
            clip.effect &&
            ('prompt' in clip.effect ? clip.effect.prompt : clip.effect.preset.replaceAll('-', ' '));
          return (
            <li key={clip.id}>
              <StudioImage src={photo?.thumbnailUrl} alt={photo?.name || 'Photo ' + (i + 1)} />
              <div>
                <b>
                  {i + 1} · {photo?.name} · {clip.duration}s
                </b>
                {!tour?.hideCaptions && tour?.beats[i]?.caption && <p>{tour.beats[i].caption}</p>}
                <p>{direction}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </details>
  );
}
