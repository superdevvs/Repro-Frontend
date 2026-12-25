import { useEffect, useRef, useState } from 'react';
import { Captions, Download, Film, Image as ImageIcon, Images, X } from 'lucide-react';
import { captions, renderBlob } from './render';
import { isVideoDesign, type SocialDesign } from './editorModel';

type ExportType = 'image/png' | 'image/jpeg' | 'video/mp4' | 'srt' | 'zip';
const suffix = { 'image/png': 'png', 'image/jpeg': 'jpg', 'video/mp4': 'mp4', srt: 'srt', zip: 'zip' };

async function createFile(
  design: SocialDesign,
  index: number,
  type: ExportType,
  signal: AbortSignal,
  onProgress: (n: number) => void,
): Promise<Blob> {
  if (type === 'srt') return new Blob([captions(design)], { type: 'application/x-subrip' });
  if (type !== 'zip') return renderBlob(design, { type, index, signal, onProgress });
  const { downloadZip } = await import('client-zip');
  const files: { name: string; input: Blob }[] = [];
  for (let i = 0; i < design.scenes.length; i++) {
    const input = await renderBlob(design, { type: 'image/png', index: i, signal });
    files.push({ name: 'page-' + String(i + 1).padStart(2, '0') + '.png', input });
    onProgress((i + 1) / design.scenes.length);
  }
  return downloadZip(files).blob();
}

export function EditorExport({
  design,
  index,
  title,
  isSessionCurrent,
  onVideoDownload,
  onClose,
}: {
  design: SocialDesign;
  index: number;
  title: string;
  isSessionCurrent: () => boolean;
  onVideoDownload?: (file: Blob) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const abort = useRef<AbortController>();
  const [progress, set] = useState<number | undefined>();
  const [error, report] = useState('');
  const video = isVideoDesign(design);
  const pages = !video && design.scenes.length > 1;
  const [mp4, setMp4] = useState<'checking' | 'available' | 'unavailable' | 'unknown'>('checking');
  const withAudio =
    (!!design.soundtrack && design.soundtrack !== 'none') ||
    (design.muteClips === false && design.scenes.some((s) => s.media?.kind === 'video'));

  useEffect(() => {
    if (!video) return;
    let active = true;
    setMp4('checking');
    void import('./reelEncode')
      .then(({ canExportReel }) =>
        canExportReel(withAudio, undefined, { width: design.width, height: design.height }),
      )
      .then((available) => {
        if (active) setMp4(available ? 'available' : 'unavailable');
      })
      .catch(() => {
        // A failed capability probe must not block a potentially working export.
        if (active) setMp4('unknown');
      });
    return () => {
      active = false;
    };
  }, [video, withAudio, design.width, design.height]);

  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => {
      abort.current?.abort();
      el.close();
    };
  }, []);

  const download = async (type: ExportType) => {
    const controller = (abort.current = new AbortController());
    set(0);
    report('');
    try {
      const file = await createFile(design, video ? design.cover : index, type, controller.signal, set);
      controller.signal.throwIfAborted();
      if (!isSessionCurrent()) return;
      const name = title.trim().replace(/[<>:"/\\|?*]/g, '-') || 'Social design';
      const detail = type.startsWith('image') ? (video ? '-cover' : pages ? '-page-' + (index + 1) : '') : '';
      const link = document.createElement('a');
      link.href = URL.createObjectURL(file);
      link.download = name + detail + '.' + suffix[type];
      link.click();
      if (type === 'video/mp4') onVideoDownload?.(file);
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      onClose();
    } catch (e) {
      if (!controller.signal.aborted)
        report(e instanceof Error ? e.message : 'Download failed. Please retry.');
    } finally {
      set(undefined);
    }
  };

  return (
    <dialog ref={dialog} className="se-dialog" onCancel={onClose} aria-label="Download design">
      <div className="se-group">
        <div className="se-between">
          <h2>Download design</h2>
          <button aria-label="Close" onClick={onClose}>
            <X />
          </button>
        </div>
        {progress !== undefined ? (
          <>
            <p role="status">Exporting {Math.round(progress * 100)}%. Keep this tab open.</p>
            <progress value={progress} max={1} />
            <button className="se-outline" onClick={onClose}>
              Cancel export
            </button>
          </>
        ) : (
          <>
            <p>
              {design.width} × {design.height} px
              {video ? ' · Cover from scene ' + (design.cover + 1) : pages ? ' · Page ' + (index + 1) : ''}
            </p>
            {video && (
              <>
                <button
                  className="se-primary"
                  disabled={mp4 === 'checking' || mp4 === 'unavailable'}
                  onClick={() => download('video/mp4')}
                >
                  <Film />
                  Download MP4
                </button>
                {mp4 === 'checking' && <p role="status">Checking MP4 support…</p>}
                {mp4 === 'unavailable' && (
                  <>
                    <p role="status">
                      MP4 export is unavailable in this browser. For motion and sound, open your saved draft
                      in Chrome or Edge with hardware acceleration enabled.
                    </p>
                    {design.scenes.length > 1 && (
                      <button className="se-outline" onClick={() => download('zip')}>
                        <Images />
                        All scenes as stills · PNG ZIP
                      </button>
                    )}
                  </>
                )}
              </>
            )}
            {pages && (
              <button className="se-primary" onClick={() => download('zip')}>
                <Images />
                All pages · PNG ZIP
              </button>
            )}
            <button className="se-outline" onClick={() => download('image/png')}>
              <ImageIcon />
              {video ? 'Cover' : 'Download'} PNG
            </button>
            <button className="se-outline" onClick={() => download('image/jpeg')}>
              <Download />
              {video ? 'Cover' : 'Download'} JPEG
            </button>
            {video && design.scenes.some((s) => s.caption.trim()) && (
              <button className="se-outline" onClick={() => download('srt')}>
                <Captions />
                Captions · SRT
              </button>
            )}
            {error && <p role="alert">{error}</p>}
          </>
        )}
      </div>
    </dialog>
  );
}
