import { useEffect, useRef, useState, type ReactElement } from 'react';
import { Box, ChevronRight } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import styles from './Plan3dDialog.module.css';

const closeMessage = 'repro-3d-plan:escape';

type Plan3dDialogProps = { address?: string; trigger?: ReactElement } & (
  { url: string; loadHtml?: never } | { url?: never; loadHtml: (signal: AbortSignal) => Promise<string> }
);

export function Plan3dDialog({ url, address, loadHtml, trigger }: Plan3dDialogProps) {
  const [open, setOpen] = useState(false);
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null);
  const [viewportReady, setViewportReady] = useState(false);
  const [html, setHtml] = useState<string>();
  const [loadFailed, setLoadFailed] = useState(false);
  const frameTitle = address ? `Interactive 3D floor plan for ${address}` : 'Interactive 3D floor plan';
  const frame = useRef<HTMLIFrameElement>(null);
  const dialogTitle = useRef<HTMLHeadingElement>(null);

  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next) {
      setViewportReady(false);
      setHtml(undefined);
      setLoadFailed(false);
    }
  }

  useEffect(() => {
    if (!open || !viewport) return;
    // The viewer reads the frame's inner size when it initializes its canvas.
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0 && entry.contentRect.height > 0) setViewportReady(true);
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [open, viewport]);

  useEffect(() => {
    if (!open || !loadHtml) return;
    const controller = new AbortController();
    void loadHtml(controller.signal).then(
      (content) => { if (!controller.signal.aborted) setHtml(content); },
      () => { if (!controller.signal.aborted) setLoadFailed(true); },
    );
    return () => controller.abort();
  }, [open, loadHtml]);

  useEffect(() => {
    if (!open) return;
    const handleMessage = (event: MessageEvent) => {
      if (event.origin === 'null' && event.source === frame.current?.contentWindow && event.data === closeMessage) {
        changeOpen(false);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [open]);

  return <Dialog open={open} onOpenChange={changeOpen}>
    <DialogTrigger asChild>
      {trigger ?? <button type="button" className={`${styles.trigger} flex w-full items-center gap-2.5 rounded-lg border bg-card px-2.5 py-2.5 text-left transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2`}>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Box className="h-4 w-4" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold">3D Plan</span>
          <span className="mt-0.5 block text-[11px] text-muted-foreground">Interactive floor plan</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>}
    </DialogTrigger>
    <DialogContent
      onOpenAutoFocus={event => { event.preventDefault(); dialogTitle.current?.focus(); }}
      className={`${styles.dialog} flex flex-col gap-0 overflow-hidden rounded-xl p-0`}
    >
      <header className="shrink-0 border-b bg-background py-3.5 pl-3 pr-12 sm:pl-4">
        <DialogTitle ref={dialogTitle} tabIndex={-1} className="text-sm outline-none">3D Plan</DialogTitle>
        <DialogDescription className="sr-only">{frameTitle}</DialogDescription>
      </header>
      <div ref={setViewport} className={`${styles.viewport} relative min-h-0 flex-1`}>
        {loadHtml && !html && <p role={loadFailed ? 'alert' : 'status'} className="p-4 text-sm text-white">
          {loadFailed ? 'The 3D Plan preview could not be opened.' : 'Loading 3D Plan…'}
        </p>}
        {viewportReady && (url || html) && <iframe ref={frame} src={url} srcDoc={html} sandbox="allow-scripts" referrerPolicy="no-referrer"
          title={frameTitle} className="absolute inset-0 block h-full w-full border-0" />}
      </div>
    </DialogContent>
  </Dialog>;
}
