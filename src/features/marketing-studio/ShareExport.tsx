import { Share2 } from 'lucide-react';
import { useState } from 'react';
import { useIsMobile } from '@/hooks/use-mobile';

type Props = { file?: File; check?: () => unknown };

// The export can outlast the initial tap's transient activation. Reuse the exact
// downloaded bytes and open the device picker directly from a second user gesture.
export function ShareExport({ file, check }: Props) {
  const mobile = useIsMobile();
  if (!mobile || !file) return null;
  let supported = false;
  try {
    supported = typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] });
  } catch {
    // Some embedded browsers expose the API but disallow sharing files.
  }
  return supported ? (
    <ShareButton key={file.name + file.lastModified} file={file} check={check} />
  ) : (
    <small>To share this file, open it in Downloads and use your device’s Share action.</small>
  );
}

function ShareButton({ file, check }: Props & { file: File }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const extension = file.name.split('.').pop()?.toUpperCase();
  async function share() {
    if (busy) return;
    setError('');
    try {
      check?.();
    } catch {
      setError('Your session changed. Reopen the project before sharing.');
      return;
    }
    setBusy(true);
    try {
      await navigator.share({ files: [file], title: file.name });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) {
        setError('Could not open sharing. Retry or share the file from Downloads.');
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button type="button" onClick={share} disabled={busy} aria-busy={busy}>
        <Share2 size={16} aria-hidden /> {busy ? 'Opening…' : 'Share ' + extension}
      </button>
      {error && <small role="alert">{error}</small>}
    </>
  );
}
