import { useEffect, useState } from 'react';
import { ArrowRight, Download, RotateCw } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { exportArtwork } from './printExport';
import { dimensions, formats, type Artwork } from './printModel';
import { PrintPreview } from './PrintPreview';

export function PrintProof({ scope, name, art, close, open }: {
  scope: string;
  name: string;
  art: Artwork;
  close: () => void;
  open: () => void;
}) {
  const [back, setBack] = useState(false);
  const [pdf, setPdf] = useState<{ url: string; filename: string }>();
  const [failed, setFailed] = useState('');
  useEffect(() => {
    let active = true;
    let url: string | undefined;
    setFailed('');
    setPdf(undefined);
    exportArtwork(scope, art, name, 'pdf', false).then(file => {
      if (!active) return;
      url = URL.createObjectURL(file);
      setPdf({ url, filename: file.name });
    }).catch(error => {
      if (active) setFailed(error instanceof Error ? error.message : 'Could not create PDF.');
    });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [scope, art, name]);
  return (
    <Dialog open onOpenChange={opened => { if (!opened) close(); }}>
      <DialogContent className="pg-modal">
        <DialogTitle>{name}</DialogTitle>
        <DialogDescription>{dimensions(art.format)} · PDF preview</DialogDescription>
        <div className="pg-art"><PrintPreview {...{ scope, art, back }} /></div>
        {failed && <p role="alert">{failed}</p>}
        <div className="pg-controls">
          {formats[art.format].sides === 2 && (
            <button onClick={() => setBack(!back)}><RotateCw size={15} />{back ? 'Front' : 'Back'}</button>
          )}
          {pdf ? <a className="inline-flex items-center gap-1" href={pdf.url} download={pdf.filename}>
            <Download size={15} />Download PDF
          </a> : !failed && <span role="status">Preparing PDF…</span>}
          <button onClick={open}>Customize<ArrowRight size={15} /></button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
