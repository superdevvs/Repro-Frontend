import { useEffect, useRef, useState } from 'react';
import { Download, Film, Image, Share2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useVideoBeta, VideoBetaNotice } from '@/features/studio-video/VideoBeta';
import { createDesign } from '../social/editorModel';
import { studio, packDesign, describeError, root } from '../social/studioApi';
import { rememberTransferredVideo } from '../social/transferredVideo';
import { reelDisclosure } from './reelDisclosure';
import { exportReel } from './renderReel';
import { isBeat } from './beatMusic';
import { deliveryBitrate, duration, hasReelAudio, stamp, type Recipe } from './reelModel';
import { ReelDialog } from './ReelDialog';

type Output = 'movie' | 'cover' | 'social';
type Props = {
  scope: string;
  recipe: Recipe;
  urls: Record<string, string>;
  time: number;
  close: () => void;
  replace: () => void;
  saveDraft: () => void;
  check: () => AbortSignal;
};
export function ExportReel({ scope, recipe, urls, time, check, close, replace, saveDraft }: Props) {
  const { locked } = useVideoBeta();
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
  const audio = hasReelAudio(recipe);
  const preferredRate = isBeat(recipe) ? 16_000_000 : 8_000_000;
  const socialRate = deliveryBitrate(duration(recipe));
  const [support, setSupport] = useState<{ movie: boolean; social: boolean; rate: number } | 'error'>();
  const movieRate = support && support !== 'error' ? support.rate : preferredRate;
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (mixed || locked) return;
    let active = true;
    setSupport(undefined);
    void import('../social/reelEncode')
      .then(async ({ canExportReel }) => {
        let rate = preferredRate;
        let movie = await canExportReel(audio, rate);
        // Keep downloads available on devices with a lower encoder limit.
        if (!movie && rate > 8_000_000) {
          rate = 8_000_000;
          movie = await canExportReel(audio, rate);
        }
        const social = count || socialRate === rate ? movie : await canExportReel(audio, socialRate);
        if (active) setSupport({ movie, social, rate });
      })
      .catch(() => {
        if (active) setSupport('error');
      });
    return () => {
      active = false;
    };
  }, [audio, count, preferredRate, socialRate, mixed, attempt, locked]);
  const canDownload = !locked && !!support && support !== 'error' && support.movie;
  const canShare = !locked && !!support && support !== 'error' && support.social;
  const unsupported = support && support !== 'error' && (!canDownload || (!count && !canShare));
  useEffect(() => () => controller.current?.abort(), []);
  async function render(target: Output) {
    if (controller.current || (locked && target !== 'cover')) return;
    const cancel = (controller.current = new AbortController());
    update(0);
    fail('');
    try {
      const signal = AbortSignal.any([check(), cancel.signal]);
      const cover = target === 'cover';
      const social = target === 'social';
      const rate = social ? socialRate : movieRate;
      const cached = social && rate < movieRate ? smallCopy : output;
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
          {
            id: asset.id,
            name: asset.name,
            kind: 'video',
            url: '',
            duration: length,
          },
        ]);
        design.template = 'blank';
        design.scenes[0].duration = length;
        design.scenes[0].motion = 'still';
        design.scenes[0].shade = 0;
        design.muteClips = !hasReelAudio(recipe);
        design.postCaption = caption;
        const saved = await studio.create(packDesign(recipe.name, design, null));
        check();
        signal.throwIfAborted();
        rememberTransferredVideo(scope, saved, design, asset, blob.size);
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
      <VideoBetaNotice source="reels" />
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
          Replace the sample shots with your own footage to create a listing video.
        </p>
      ) : (
        <p>
          Review the property details and disclose any virtual staging. Save an editable draft to keep your
          original shots.
        </p>
      )}
      {recipe.showText === false && recipe.shots.some((shot) => reelDisclosure(recipe, shot)) && (
        <p className="rs-notice">
          Captions are off, including the visualization label. Turn captions on or add a disclosure before sharing.
        </p>
      )}
      {!!count && !busy && (
        <button className={unsupported ? undefined : 'rs-primary'} onClick={replace}>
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
            {locked ? (
              <button className="rs-primary" onClick={saveDraft}>
                Save editable draft
              </button>
            ) : !support ? (
              <p role="status">Checking video export…</p>
            ) : support === 'error' ? (
              <div className="rs-row">
                <p role="alert">Couldn’t load the video exporter.</p>
                <button onClick={() => retry((n) => n + 1)}>Try again</button>
              </div>
            ) : unsupported ? (
              <>
                <p role="status" className="rs-notice">
                  {!canDownload && !canShare
                    ? 'MP4 export isn’t supported here. Save your draft to open it in Chrome or Edge, or download the cover now.'
                    : !canDownload
                      ? 'This browser supports the smaller Social draft only. Save your project to export the full MP4 elsewhere.'
                      : 'This browser can download the full MP4 but can’t prepare a smaller Social draft.'}
                </p>
                <button className="rs-primary" onClick={saveDraft}>
                  Save editable draft
                </button>
              </>
            ) : null}
            <div className="rs-row">
              <button
                disabled={!canDownload}
                className={canDownload ? 'rs-primary' : undefined}
                onClick={() => void render('movie')}
              >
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
                  {canShare && (
                    <label>
                      Social caption
                      <textarea
                        rows={3}
                        value={caption}
                        maxLength={2200}
                        onChange={(e) => setCaption(e.target.value)}
                      />
                    </label>
                  )}
                  <button disabled={!canShare} onClick={() => void render('social')}>
                    <Share2 /> Create Social draft
                  </button>
                  {canShare && (
                    <p>
                      Choose TikTok or another destination during review. Creating a draft doesn’t publish it.
                      {socialRate < movieRate
                        ? ' A smaller copy will be prepared for Social. The MP4 download keeps its full quality.'
                        : ''}
                    </p>
                  )}
                </>
              ))}
          </>
        )
      )}
      {error && <p role="alert">{error}</p>}
    </ReelDialog>
  );
}
