import { useEffect, useRef, useState } from 'react';
import { beatPoster } from './beatPosters';
import { isPhoto, samplePath, sourceKey, sourceWindow, type Shot } from './reelModel';

// Timeline cells can be much wider than the embedded still on a Retina
// display. Only visible cells that need extra pixels request a larger copy.
function PhotoThumb({ poster, url }: { poster?: string; url?: string }) {
  const ref = useRef<HTMLImageElement>(null);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const image = ref.current;
    if (!image || !poster || !url || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      if (entry.boundingClientRect.width * window.devicePixelRatio > (image.naturalWidth || 216)) {
        image.fetchPriority = 'low';
        setFull(true);
      }
    });
    observer.observe(image);
    return () => observer.disconnect();
  }, [poster, url]);
  return <img ref={ref} src={full ? url : poster || url} alt="" onError={() => setFull(false)} />;
}

export function Thumb({ shot, urls }: { shot: Shot; urls: Record<string, string> }) {
  const ref = useRef<HTMLVideoElement>(null);
  const url = urls[sourceKey(shot)];
  const { trim, span } = sourceWindow(shot, shot.source?.duration ?? 5);
  const frame = trim + Math.min(0.24, span / 2);
  // Each cut from a single walkthrough must show its own frame, even when the URL does not change.
  useEffect(() => {
    const video = ref.current;
    if (!video || !url) return;
    const position = () => {
      if (Number.isFinite(video.duration))
        video.currentTime = Math.min(Math.max(0, video.duration - 0.05), frame);
    };
    if (video.readyState >= 1) position();
    else video.addEventListener('loadedmetadata', position);
    return () => video.removeEventListener('loadedmetadata', position);
  }, [frame, url]);
  if (isPhoto(shot)) return <PhotoThumb key={url} poster={beatPoster(sourceKey(shot))} url={url} />;
  return shot.source ? (
    <video ref={ref} muted preload="metadata" playsInline src={url} />
  ) : (
    <img src={samplePath(shot.clip)} alt="" />
  );
}

// Decode a small strip once per trim instead of keeping a separate player for every timeline tile.
export function FilmStrip({ shot, urls }: { shot: Shot; urls: Record<string, string> }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const url = urls[sourceKey(shot)];
  const { trim, span } = sourceWindow(shot, shot.source?.duration ?? 5);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!url) return;
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    const release = () => {
      video.onseeked = null;
      video.onloadedmetadata = null;
      video.removeAttribute('src');
      video.load();
    };
    const count = Math.max(
      1,
      Math.min(8, Math.round(canvas.clientWidth / Math.max(24, canvas.clientHeight))),
    );
    const size = 96;
    canvas.width = count * size;
    canvas.height = size;
    let index = 0;
    function seek() {
      video.currentTime = Math.min(Math.max(0, video.duration - 0.05), trim + (span * (index + 0.5)) / count);
    }
    video.onloadedmetadata = seek;
    video.onseeked = () => {
      const w = video.videoWidth,
        h = video.videoHeight;
      const side = Math.min(w, h);
      if (!side) return;
      // Fill the strip immediately, then refine it as later frames decode.
      for (let cell = index; cell < (index === 0 ? count : index + 1); cell++) {
        ctx.drawImage(video, (w - side) / 2, (h - side) / 2, side, side, size * cell, 0, size, size);
      }
      if (++index < count) seek();
      else release();
    };
    // Scrubbing or dragging a trim control should not continually allocate decoders.
    const timer = setTimeout(() => {
      video.src = url;
    }, 120);
    return () => {
      clearTimeout(timer);
      release();
    };
  }, [url, trim, span]);
  if (isPhoto(shot)) return <PhotoThumb key={url} poster={beatPoster(sourceKey(shot))} url={url} />;
  return shot.source ? <canvas ref={ref} aria-hidden /> : <img src={samplePath(shot.clip)} alt="" />;
}

export function Framing({ shot, patchShot }: { shot: Shot; patchShot: (changes: Partial<Shot>) => void }) {
  return (
    <>
      <label>
        Frame zoom · {Math.round((shot.zoom ?? 1) * 100)}%
        <input
          type="range"
          min="1"
          max="2.5"
          step=".01"
          value={shot.zoom ?? 1}
          onChange={(e) => patchShot({ zoom: Number(e.target.value) })}
        />
      </label>
      <div className="rs-two">
        <label>
          Frame left / right
          <input
            type="range"
            min="0"
            max="1"
            step=".01"
            value={shot.focalX ?? 0.5}
            onChange={(e) => patchShot({ focalX: Number(e.target.value) })}
          />
        </label>
        <label>
          Frame up / down
          <input
            type="range"
            min="0"
            max="1"
            step=".01"
            value={shot.focalY ?? 0.5}
            onChange={(e) => patchShot({ focalY: Number(e.target.value) })}
          />
        </label>
      </div>
    </>
  );
}
