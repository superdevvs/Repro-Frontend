import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { getMlsVideoSelection, saveMlsVideoSelection, MlsVideoRequestError, type MlsVideoChoice, type MlsVideoSelection as Selection } from '@/services/mlsVideoService';

type Draft = 'same' | 'different' | 'skip' | 'automatic';

interface Props {
  shootId: string | number;
  unitId?: string | number;
  hasBrandedLink: boolean;
  hasManualMlsLink: boolean;
  onSaved?: () => void;
  children: (selection: Selection | null) => ReactNode;
}

export function MlsVideoSelection({ shootId, unitId, hasBrandedLink, hasManualMlsLink, onSaved, children }: Props) {
  const id = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [fileId, setFileId] = useState<number | null | undefined>();
  const [reviewed, setReviewed] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void getMlsVideoSelection(shootId, unitId, controller.signal).then(value => {
      if (!controller.signal.aborted) setSelection(value);
    }).catch((error: Error) => {
      if (!controller.signal.aborted) setLoadError(error.message);
    });
    return () => controller.abort();
  }, [shootId, unitId, attempt]);

  const candidates = selection?.candidates ?? [];
  const sameVideo = !hasBrandedLink && candidates.length === 1 ? candidates[0] : undefined;
  const alternateCandidates = sameVideo ? [] : candidates;
  const savedFile = candidates.find(candidate => candidate.id === selection?.selection.file_id);
  const approvedVersion = selection?.selection.content_version;
  const activeDraft = draft ?? (selection?.selection.mode === 'skip' ? 'skip' : sameVideo ? 'same' : 'different');
  const suggestedId = savedFile?.id ?? (alternateCandidates.length === 1 ? alternateCandidates[0].id : undefined);
  const selectedFile = activeDraft === 'same' ? sameVideo
    : alternateCandidates.find(candidate => candidate.id === (fileId === undefined ? suggestedId : fileId));
  const choosingFile = activeDraft === 'same' || activeDraft === 'different';
  const choice: MlsVideoChoice | null = choosingFile
    ? selectedFile && reviewed ? { mode: 'file', file_id: selectedFile.id, content_version: selectedFile.content_version, confirmed: true } : null
    : { mode: activeDraft };
  const updatedSinceReview = savedFile && approvedVersion != null && approvedVersion !== savedFile.content_version;
  const fileStatus = updatedSinceReview ? 'Review updated video' : savedFile?.name ?? 'Selected video unavailable';
  const status = selection?.selection.mode === 'skip' ? 'MLS video skipped'
    : selection?.selection.mode === 'file' ? fileStatus : '';

  const clearReview = () => {
    setReviewed(false);
    setPreviewOpen(false);
    setSaveError('');
  };
  const close = () => {
    setOpen(false);
    setDraft(null);
    setFileId(undefined);
    clearReview();
    toggle.current?.focus();
  };
  const changeDraft = (next: Draft) => {
    setDraft(next);
    clearReview();
  };
  const save = async () => {
    if (!choice || saving) return;
    setSaving(true);
    setSaveError('');
    try {
      setSelection(await saveMlsVideoSelection(shootId, unitId, choice));
      close();
      onSaved?.();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Could not save the MLS video choice.');
      if (error instanceof MlsVideoRequestError && (error.status === 409 || error.status === 422)) {
        setReviewed(false);
        setPreviewOpen(false);
        setSelection(null);
        setAttempt(previous => previous + 1);
      }
    } finally {
      setSaving(false);
    }
  };

  return <>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="min-w-0">
        <Label>MLS Video</Label>
        {status && <p className="break-words text-xs text-muted-foreground" role="status">{status}</p>}
      </div>
      <Button
        ref={toggle}
        type="button"
        variant="outline"
        size="sm"
        aria-expanded={open}
        aria-controls={id}
        aria-disabled={saving}
        onClick={() => {
          if (saving) return;
          if (open) close();
          else setOpen(true);
        }}
      >Choose MLS video</Button>
    </div>
    {children(selection)}
    <div id={id} hidden={!open} className="space-y-3 rounded-md border bg-muted/30 p-3 text-sm">
      {saveError && <p className="text-xs text-destructive" role="alert">{saveError}</p>}
      {loadError && <div className="space-y-2" role="alert">
        <p>{loadError}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => { setLoadError(''); setAttempt(previous => previous + 1); }}>Retry</Button>
      </div>}
      {!selection && !loadError && <p className="text-xs text-muted-foreground" role="status">Loading uploaded videos…</p>}
      {selection && <>
        <fieldset disabled={saving} className="space-y-2">
          <legend className="mb-2 font-medium">What should appear on the MLS tour?</legend>
          {sameVideo && <label className="flex items-center gap-2">
            <input type="radio" name={id} checked={activeDraft === 'same'} onChange={() => changeDraft('same')} className="accent-primary" />
            Use the same video on MLS
          </label>}
          <label className="flex items-center gap-2">
            <input type="radio" name={id} checked={activeDraft === 'different'} onChange={() => changeDraft('different')} className="accent-primary" />
            {sameVideo ? 'Choose a different video' : 'Choose an uploaded video'}
          </label>
          {activeDraft === 'different' && (alternateCandidates.length
            ? <select aria-label="Uploaded MLS video" className="ml-5 max-w-[calc(100%-1.25rem)] rounded-md border bg-background p-1.5"
                value={selectedFile?.id ?? ''} onChange={event => { setFileId(Number(event.target.value) || null); clearReview(); }}>
                <option value="">Select a video</option>
                {alternateCandidates.map(candidate => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
              </select>
            : <p className="ml-5 text-xs text-muted-foreground">Upload {sameVideo ? 'another' : 'a'} video in Media to select it here.</p>)}
          {choosingFile && selectedFile && <div className="ml-5 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 break-all text-xs text-muted-foreground">{selectedFile.name}</span>
              {selectedFile.preview_url && <Button type="button" variant="link" size="sm" className="h-auto p-0"
                aria-expanded={previewOpen} onClick={() => setPreviewOpen(previous => !previous)}>
                {previewOpen ? 'Hide preview' : 'Preview video'}
              </Button>}
            </div>
            {previewOpen && selectedFile.preview_url && <video key={`${selectedFile.id}:${selectedFile.content_version}`} controls playsInline preload="metadata"
              aria-label={`Preview ${selectedFile.name}`} src={selectedFile.preview_url} className="max-h-56 w-full rounded bg-black" />}
          </div>}
          <label className="flex items-center gap-2">
            <input type="radio" name={id} checked={activeDraft === 'skip'} onChange={() => changeDraft('skip')} className="accent-primary" />
            Skip MLS video
          </label>
          {selection.selection.mode !== 'automatic' && <label className="flex items-center gap-2">
            <input type="radio" name={id} checked={activeDraft === 'automatic'} onChange={() => changeDraft('automatic')} className="accent-primary" />
            {hasManualMlsLink ? 'Use the saved MLS link' : 'Use automatic selection'}
          </label>}
        </fieldset>
        {choosingFile && selectedFile && <label className="flex items-start gap-2 border-t pt-2 text-xs">
          <input type="checkbox" checked={reviewed} onChange={event => setReviewed(event.target.checked)} disabled={saving} className="mt-0.5 accent-primary" />
          I’ve confirmed this video has no agent or brokerage branding.
        </label>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={close}>Cancel</Button>
          <Button type="button" size="sm" disabled={saving || !choice} onClick={() => void save()}>{saving ? 'Saving…' : 'Save choice'}</Button>
        </div>
      </>}
    </div>
  </>;
}
