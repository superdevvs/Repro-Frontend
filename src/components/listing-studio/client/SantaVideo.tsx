import { useEffect, useRef, useState } from 'react';
import { Download, Film, Loader2, Play } from 'lucide-react';

type VideoProps = {
  status?: string | null;
  load: (signal?: AbortSignal) => Promise<Blob>;
  readOnly?: boolean;
  sourceId?: string | number;
};

export function SantaVideo({ status, load, readOnly, sourceId }: VideoProps) {
  if (status === 'queued' || status === 'processing') {
    return <p role="status" className="flex items-center gap-2 text-xs leading-5">
      <Loader2 size={15} aria-hidden className="animate-spin motion-reduce:animate-none" />
      {status === 'queued' ? 'Video queued' : 'Creating your 5-second video…'}
    </p>;
  }
  if (status === 'failed') return <p role="status" className="text-xs leading-5">The video couldn’t be created. Your photo is unchanged.</p>;
  if (status !== 'completed') return null;
  if (readOnly) return <p className="flex items-center gap-2 text-xs"><Film size={15} aria-hidden />Video ready</p>;
  return <VideoPlayer key={sourceId} load={load} />;
}

function VideoPlayer({ load }: Pick<VideoProps, 'load'>) {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<AbortController>();
  const objectUrl = useRef<string>();
  useEffect(() => () => {
    request.current?.abort();
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
  }, []);
  const view = async () => {
    if (request.current || objectUrl.current) return;
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError('');
    try {
      const file = await load(controller.signal);
      if (controller.signal.aborted) return;
      if (!(file instanceof Blob) || !file.size || file.type.split(';')[0] !== 'video/mp4') throw new Error();
      objectUrl.current = URL.createObjectURL(file);
      setUrl(objectUrl.current);
    } catch {
      if (!controller.signal.aborted) setError('The video could not be loaded. Please try again.');
    } finally {
      request.current = undefined;
      if (!controller.signal.aborted) setLoading(false);
    }
  };
  const action = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-current/20 px-3 py-2 text-xs font-medium hover:bg-muted/10';
  return <section aria-label="Holiday video" className="min-w-0 space-y-2">
    {url && <video className="block max-h-[40dvh] w-full rounded-lg bg-black object-contain" src={url} controls playsInline
      aria-label="5-second holiday video" onError={() => setError('Playback unavailable. Download the MP4 to watch it.')} />}
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="inline-flex items-center gap-1.5 text-xs"><Film size={15} aria-hidden />5s · MP4</span>
      {url
        ? <a className={action} href={url} download="holiday-video.mp4"><Download size={15} aria-hidden />Download video</a>
        : <button type="button" className={action} disabled={loading} onClick={() => void view()}>
          {loading ? <Loader2 size={15} aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Play size={15} aria-hidden />}
          {loading ? 'Loading video…' : 'View video'}
        </button>}
    </div>
    {error && <p role="alert" className="text-xs leading-5">{error}</p>}
  </section>;
}
