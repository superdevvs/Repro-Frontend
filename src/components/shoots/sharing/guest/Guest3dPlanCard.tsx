import { useEffect, useRef, useState } from 'react';
import { Box, ChevronRight } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';

const closeMessage = 'repro-3d-plan:escape';

export function Guest3dPlanCard({ url, address }: { url: string; address: string }) {
  const [open, setOpen] = useState(false);
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null);
  const [viewportReady, setViewportReady] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const dialogTitle = useRef<HTMLHeadingElement>(null);

  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next) setViewportReady(false);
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
      <button type="button" className="flex w-full items-center gap-2.5 rounded-lg border bg-card px-2.5 py-2.5 text-left transition-colors hover:border-primary/45 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Box className="h-4 w-4" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold">3D Plan</span>
          <span className="mt-0.5 block text-[11px] text-muted-foreground">Interactive floor plan</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>
    </DialogTrigger>
    <DialogContent
      onOpenAutoFocus={event => { event.preventDefault(); dialogTitle.current?.focus(); }}
      className="flex h-[min(88dvh,820px)] w-[calc(100vw-20px)] max-w-[1180px] flex-col gap-0 overflow-hidden rounded-xl p-0 data-[state=open]:animate-none data-[state=closed]:animate-none"
    >
      <header className="shrink-0 border-b bg-background py-3.5 pl-3 pr-12 sm:pl-4">
        <DialogTitle ref={dialogTitle} tabIndex={-1} className="text-sm outline-none">3D Plan</DialogTitle>
        <DialogDescription className="sr-only">Explore the floor plan for {address}.</DialogDescription>
      </header>
      <div ref={setViewport} className="relative min-h-0 flex-1 bg-[#071526]">
        {viewportReady && <iframe ref={frame} src={url} sandbox="allow-scripts" referrerPolicy="no-referrer"
          title={`Interactive 3D floor plan for ${address}`} className="absolute inset-0 block h-full w-full border-0" />}
      </div>
    </DialogContent>
  </Dialog>;
}
