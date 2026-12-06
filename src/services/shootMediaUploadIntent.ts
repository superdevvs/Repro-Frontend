type MediaDisplayTab = 'uploaded' | 'edited';
type UploadIntent = { shootId: string; displayTab: MediaDisplayTab; createdAt: number };

const OPEN_UPLOAD_EVENT = 'shoot-media-open-upload';
let pending: UploadIntent | undefined;

export function openShootMediaUpload(shootId: string | number, displayTab: MediaDisplayTab) {
  const intent: UploadIntent = { shootId: String(shootId), displayTab, createdAt: Date.now() };
  pending = intent;
  if (!window.dispatchEvent(new CustomEvent(OPEN_UPLOAD_EVENT, { detail: intent, cancelable: true })) && pending === intent) {
    pending = undefined;
  }
}

export function subscribeShootMediaUpload(
  shootId: string | number,
  open: (displayTab: MediaDisplayTab) => void,
) {
  const id = String(shootId);
  const handleOpen = (event: Event) => {
    const intent = (event as CustomEvent<UploadIntent>).detail;
    if (String(intent?.shootId) !== id) return;
    event.preventDefault();
    open(intent.displayTab === 'uploaded' ? 'uploaded' : 'edited');
  };
  window.addEventListener(OPEN_UPLOAD_EVENT, handleOpen);

  const initialIntent = pending;
  if (initialIntent?.shootId === id && Date.now() - initialIntent.createdAt < 120_000) {
    open(initialIntent.displayTab);
    // The responsive modal can mount both media panes in the same commit.
    queueMicrotask(() => {
      if (pending === initialIntent) pending = undefined;
    });
  }
  return () => window.removeEventListener(OPEN_UPLOAD_EVENT, handleOpen);
}
