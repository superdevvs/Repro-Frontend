import { useEffect, useRef, useState } from 'react';
import { Download, Film, Image, Share2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { createDesign } from '../social/editorModel';
import { studio, packDesign, describeError, root } from '../social/studioApi';
import { createMotion } from './motion';
import { mix } from './sound';
import { deliveryBitrate, duration, stamp, type Recipe } from './reelModel';
import { ReelDialog } from './ReelDialog';

type Output = 'movie' | 'cover' | 'social';
type Props = {
  recipe: Recipe;
  urls: Record<string, string>;
  time: number;
  close: () => void;
  replace: () => void;
  check: () => AbortSignal;
};
async function exportReel(
  recipe: Recipe,
  urls: Record<string, string>,
  signal: AbortSignal,
  progress: (n: number) => void,
  cover?: number,
  bitrate = 8_000_000,
) {
  const canvas = document.createElement('canvas');
  const stage = createMotion(canvas, urls, 2);
  const sample = recipe.shots.every((s) => !s.source);
  const frame = async (t: number) => {
    signal.throwIfAborted();
    if (!(await stage.ready(recipe, t)))
      throw Error('A video could not be decoded. Check your footage and retry.');
    stage.draw(recipe, t, false);
    if (sample) {
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'rgba(0,0,0,.7)';
      ctx.fillRect(170, 863, 200, 42);
      ctx.textAlign = 'center';
      ctx.fillStyle = 'white';
      ctx.font = '600 18px Arial';
      ctx.fillText('SAMPLE VIDEO', 270, 890);
    }
  };
  try {
    if (!sample && recipe.shots.some((s) => !s.source))
      throw Error('Replace the remaining sample videos before exporting.');
    if (cover != null) {
      await frame(cover);
      return await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (file) => (file ? resolve(file) : reject(Error('Could not export the cover.'))),
          'image/jpeg',
          0.98,
        ),
      );
    }
    const [{ encodeReel }, audio] = await Promise.all([import('../social/reelEncode'), mix(recipe, urls)]);
    const file = await encodeReel({
      canvas,
      frame,
      audio,
      signal,
      onProgress: progress,
      duration: duration(recipe),
      bitrate,
    });
    if ((await file.slice(4, 8).text()) !== 'ftyp') throw Error('The MP4 could not be verified.');
    return file;
  } finally {
    stage.dispose();
    canvas.width = canvas.height = 0;
  }
}

export function ExportReel({ recipe, urls, time, check, close, replace }: Props) {
  const [progress, update] = useState<number>();
  const [post, setPost] = useState('');
  const [caption, setCaption] = useState('');
  const [error, fail] = useState('');
  const controller = useRef<AbortController>();
  const output = useRef<Blob>();
  const smallCopy = useRef<Blob>();
  const count = recipe.shots.filter((s) => !s.source).length;
  const mixed = count > 0 && count < recipe.shots.length;
  const busy = progress !== undefined;
  useEffect(() => () => controller.current?.abort(), []);
  async function render(target: Output) {
    if (controller.current) return;
    const cancel = (controller.current = new AbortController());
    update(0);
    fail('');
    try {
      const signal = AbortSignal.any([check(), cancel.signal]);
      const cover = target === 'cover';
      const social = target === 'social';
      const rate = social ? deliveryBitrate(duration(recipe)) : 8_000_000;
      const cached = social && rate < 8_000_000 ? smallCopy : output;
      const blob =
        (!cover && cached.current) ||
        (await exportReel(recipe, urls, signal, update, cover ? time : undefined, rate));
      signal.throwIfAborted();
      check();
      if (!cover) cached.current = blob;
      const name =
        (recipe.name.replace(/[^\p{L}\p{N}_-]+/gu, '-').slice(0, 72) || 'reel') +
        (cover ? '-cover.jpg' : '.mp4');
      if (target === 'social') {
        if (count) throw Error('Replace all samples with approved footage.');
        if (blob.size > 30000000)
          throw Error('This copy exceeds 30 MB. Shorten the reel for TikTok, or download the master.');
        const asset = await studio.upload(new File([blob], name, { type: 'video/mp4' }), signal);
        check();
        signal.throwIfAborted();
        const length = duration(recipe);
        const design = createDesign('reel', [
          { id: asset.id, name: asset.name, kind: 'video', url: '', duration: length },
        ]);
        design.template = 'blank';
        design.scenes[0].duration = length;
        design.scenes[0].motion = 'still';
        design.scenes[0].shade = 0;
        design.muteClips =
          (recipe.sound === 'off' || recipe.volume === 0) && !recipe.shots.some((s) => s.clipVolume);
        design.postCaption = caption;
        const saved = await studio.create(packDesign(recipe.name, design, null));
        check();
        setPost(saved.id);
      } else {
        const a = document.createElement('a');
        a.download = name;
        a.href = URL.createObjectURL(blob);
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      }
    } catch (e) {
      if (!cancel.signal.aborted) fail(describeError(e));
    } finally {
      controller.current = undefined;
      update(undefined);
    }
  }
  return (
    <ReelDialog title="Review & export" close={close} locked={busy}>
      <div className="rs-row">
        <Film />
        <b>1080 × 1920</b>
        <span>MP4 · 30 fps · {duration(recipe)}s</span>
      </div>
      {mixed ? (
        <p className="rs-notice">
          Replace the remaining {count} sample shots with your footage before exporting.
        </p>
      ) : count ? (
        <p className="rs-notice">
          Sample footage from different homes. Download a labeled preview or replace all shots to create a
          listing reel.
        </p>
      ) : (
        <p>
          Review the property details and disclose any virtual staging. Your Social draft includes a rendered
          copy. Keep this project to edit the original shots.
        </p>
      )}
      {!!count && !busy && (
        <button className="rs-primary" onClick={replace}>
          Use my footage
        </button>
      )}
      {busy ? (
        <>
          <progress max="1" value={progress} />
          <div className="rs-row">
            <span>{Math.round(progress * 100)}% · Keep this tab visible</span>
            {progress < 0.98 && <button onClick={() => controller.current?.abort()}>Cancel</button>}
          </div>
        </>
      ) : (
        !mixed && (
          <>
            <div className="rs-row">
              <button className="rs-primary" onClick={() => void render('movie')}>
                <Download /> Download {count ? 'sample ' : ''}MP4
              </button>
              <button onClick={() => void render('cover')}>
                <Image /> Cover · {stamp(time)}
              </button>
            </div>
            {!count &&
              (post ? (
                <Link to={root + '/designs/' + post}>Open saved Social draft ↗</Link>
              ) : (
                <>
                  <label>
                    Social caption
                    <textarea
                      rows={3}
                      value={caption}
                      maxLength={2200}
                      onChange={(e) => setCaption(e.target.value)}
                    />
                  </label>
                  <button onClick={() => void render('social')}>
                    <Share2 /> Create Social draft
                  </button>
                  <p>
                    Choose TikTok or another destination during review. Creating a draft doesn’t publish it.
                    {deliveryBitrate(duration(recipe)) < 8_000_000
                      ? ' A smaller copy will be prepared for Social. The MP4 download keeps its full quality.'
                      : ''}
                  </p>
                </>
              ))}
          </>
        )
      )}
      {error && <p role="alert">{error}</p>}
    </ReelDialog>
  );
}
