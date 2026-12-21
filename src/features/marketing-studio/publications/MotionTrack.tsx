import { useEffect, useRef, useState } from 'react';
import { Mic, Square, Upload } from 'lucide-react';
import { studio, describeError } from '../social/studioApi';
import type { Publication, Section } from './publication';

// Voice takes are video/webm with an inert video track. This keeps uploads on the
// existing authenticated, scanned private-video path. No camera access is requested.
async function capture(
  seconds: number,
  signal: AbortSignal,
  status: (value: boolean) => void,
): Promise<File> {
  if (
    !navigator.mediaDevices?.getUserMedia ||
    !globalThis.MediaRecorder ||
    !MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
  )
    throw Error('Use a microphone in Chrome or Edge, or upload a narrated video.');
  const mic = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 90;
  const context = canvas.getContext('2d')!;
  const video = canvas.captureStream(4);
  let timer: number, redraw: number;
  try {
    signal.throwIfAborted();
    return await new Promise<File>((resolve, reject) => {
      const recorder = new MediaRecorder(
        new MediaStream([...video.getVideoTracks(), ...mic.getAudioTracks()]),
        { mimeType: 'video/webm;codecs=vp8,opus' },
      );
      const data: Blob[] = [];
      const stop = () => {
        if (recorder.state !== 'inactive') recorder.stop();
      };
      recorder.ondataavailable = (e) => {
        if (e.data.size) data.push(e.data);
      };
      recorder.onerror = () => reject(Error('The recording stopped. Try again.'));
      recorder.onstop = () => {
        if (!data.length) return reject(Error('No audio recorded.'));
        resolve(new File(data, 'Narration.webm', { type: 'video/webm' }));
      };
      signal.addEventListener('abort', stop, { once: true });
      recorder.start();
      status(true);
      redraw = window.setInterval(() => context.fillRect(0, 0, 160, 90), 200);
      timer = window.setTimeout(stop, seconds * 1000);
    });
  } finally {
    clearTimeout(timer);
    clearInterval(redraw);
    [...video.getTracks(), ...mic.getTracks()].forEach((t) => t.stop());
    status(false);
  }
}
export default function MotionTrack({
  d,
  index,
  change,
  check,
  fail,
  block,
}: {
  d: Publication;
  index: number;
  change: (d: Publication) => void;
  check: () => AbortSignal;
  fail: (message: string) => void;
  block: (value: boolean) => void;
}) {
  const s = d.sections[index];
  const [recording, record] = useState(false);
  const [take, setTake] = useState<{ file: File; url: string }>();
  const session = useRef<AbortController>();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      session.current?.abort();
    };
  }, []);
  useEffect(
    () => () => {
      if (take) URL.revokeObjectURL(take.url);
    },
    [take],
  );
  function attach(id?: string, mode?: Section['clipMode'], assets = d.assets) {
    change({
      ...d,
      assets,
      sections: d.sections.map((v, i) =>
        i === index ? { ...s, clipId: id || undefined, clipMode: id ? mode : undefined } : v,
      ),
    });
  }
  async function upload(file?: File, voice = false) {
    if (!file) return;
    block(true);
    try {
      const entry = await studio.upload(file, check());
      check();
      if (!entry.mime.startsWith('video/')) throw Error('Choose a video file.');
      attach(
        entry.id,
        voice ? 'voice' : 'silent',
        d.assets.some((a) => a.id === entry.id) ? d.assets : [...d.assets, entry],
      );
      setTake(undefined);
    } catch (e) {
      fail(describeError(e));
    } finally {
      block(false);
    }
  }
  async function begin() {
    const current = new AbortController();
    session.current = current;
    try {
      const signal = check();
      const stop = () => current.abort();
      signal.addEventListener('abort', stop, { once: true });
      const file = await capture(s.seconds, current.signal, record).finally(() =>
        signal.removeEventListener('abort', stop),
      );
      if (!mounted.current) return;
      check();
      setTake({ file, url: URL.createObjectURL(file) });
    } catch (e) {
      if (mounted.current) fail(describeError(e));
    }
  }
  const clips = d.assets.filter((v) => v.mime.startsWith('video/'));
  return (
    <>
      <label>
        Motion clip
        <select value={s.clipId || ''} onChange={(e) => attach(e.target.value, 'silent')}>
          <option value="">Use photo</option>
          {clips.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
            </option>
          ))}
        </select>
      </label>
      {s.clipId && (
        <label>
          Playback
          <select
            value={s.clipMode}
            onChange={(e) => attach(s.clipId, e.target.value as Section['clipMode'])}
          >
            <option value="silent">Video only</option>
            <option value="sound">Video with sound</option>
            <option value="voice">Narration over photo</option>
          </select>
        </label>
      )}
      <label className="pub-upload">
        <Upload size={15} />
        Upload a clip
        <input
          type="file"
          aria-label="Upload a clip"
          accept="video/mp4,video/webm,video/quicktime"
          onChange={(e) => {
            void upload(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </label>
      <p>
        Each slide uses one clip or voice take. The main photo appears in static exports. Recording stops
        after {s.seconds} seconds.
      </p>
      {recording ? (
        <button onClick={() => session.current?.abort()}>
          <Square size={14} />
          Stop recording
        </button>
      ) : (
        <button onClick={begin}>
          <Mic size={15} />
          Record narration
        </button>
      )}
      {take && (
        <>
          <audio controls src={take.url} />
          <div className="pub-row">
            <button onClick={() => setTake(undefined)}>Discard</button>
            <button onClick={() => upload(take.file, true)}>Upload narration</button>
          </div>
        </>
      )}
    </>
  );
}
