import { useEffect, useId, useRef, useState, type ReactNode, type Ref } from 'react';
import { Film } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { getMlsVideoSelection, saveMlsVideoSelection, MlsVideoRequestError, type MlsVideoChoice, type MlsVideoSelection as Selection } from '@/services/mlsVideoService';
import type { TourLinkAction } from './TourLinkRow';

type Draft = { mode: 'file'; fileId: number } | { mode: 'skip' | 'automatic' };

interface Props {
  shootId: string | number;
  unitId?: string | number;
  hasManualMlsLink: boolean;
  onSaved?: () => void;
  children: (selection: Selection | null, action: TourLinkAction, menuTriggerRef: Ref<HTMLButtonElement>) => ReactNode;
}

export function MlsVideoSelection({ shootId, unitId, hasManualMlsLink, onSaved, children }: Props) {
  const id = useId();
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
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
  const savedFile = candidates.find(candidate => candidate.id === selection?.selection.file_id);
  const approvedVersion = selection?.selection.content_version;
  const suggestedFile = savedFile ?? (candidates.length === 1 ? candidates[0] : null);
  const defaultDraft: Draft | null = selection?.selection.mode === 'skip' ? { mode: 'skip' }
    : suggestedFile ? { mode: 'file', fileId: suggestedFile.id } : null;
  const activeDraft = draft ?? defaultDraft;
  const selectedFile = activeDraft?.mode === 'file' ? candidates.find(candidate => candidate.id === activeDraft.fileId) : undefined;
  const choice: MlsVideoChoice | null = !activeDraft ? null
    : activeDraft.mode !== 'file' ? { mode: activeDraft.mode }
    : selectedFile && reviewed ? { mode: 'file', file_id: selectedFile.id, content_version: selectedFile.content_version, confirmed: true } : null;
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
    clearReview();
    menuTrigger.current?.focus();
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
    <div className="min-w-0">
      <Label>MLS Video</Label>
      {status && <p className="break-words text-xs text-muted-foreground" role="status">{status}</p>}
    </div>
    {children(selection, {
      key: 'choose-mls-video',
      label: 'Choose MLS video',
      icon: Film,
      disabled: saving,
      onSelect: () => setOpen(true),
      focusAfterMenuClose: () => picker.current,
    }, menuTrigger)}
    <div ref={picker} tabIndex={-1} role="group" aria-label="MLS video picker" hidden={!open} className="space-y-3 rounded-md border bg-muted/30 p-3 text-sm">
      {saveError && <p className="text-xs text-destructive" role="alert">{saveError}</p>}
      {loadError && <div className="space-y-2" role="alert">
        <p>{loadError}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => { setLoadError(''); setAttempt(previous => previous + 1); }}>Retry</Button>
      </div>}
      {!selection && !loadError && <p className="text-xs text-muted-foreground" role="status">Loading uploaded videos…</p>}
      {selection && <>
        <fieldset disabled={saving} className="space-y-2">
          <legend className="mb-2 font-medium">Uploaded videos</legend>
          {candidates.length ? <div className="max-h-48 space-y-1 overflow-y-auto rounded-md border bg-background p-1">
            {candidates.map(candidate => <label key={candidate.id} className="flex items-start gap-2 rounded px-2 py-1.5 hover:bg-muted">
              <input type="radio" name={id} checked={selectedFile?.id === candidate.id}
                onChange={() => changeDraft({ mode: 'file', fileId: candidate.id })} className="mt-1 shrink-0 accent-primary" />
              <span className="min-w-0 break-words">{candidate.name}</span>
            </label>)}
          </div> : <p className="text-xs text-muted-foreground">Upload a video in Media to select it here.</p>}
          {selectedFile?.preview_url && <div className="space-y-2">
            <Button type="button" variant="link" size="sm" className="h-auto p-0" aria-expanded={previewOpen}
              onClick={() => setPreviewOpen(previous => !previous)}>
              {previewOpen ? 'Hide preview' : 'Preview video'}
            </Button>
            {previewOpen && <video key={`${selectedFile.id}:${selectedFile.content_version}`} controls playsInline preload="metadata"
              aria-label={`Preview ${selectedFile.name}`} src={selectedFile.preview_url} className="max-h-56 w-full rounded bg-black" />}
          </div>}
          <label className="flex items-center gap-2">
            <input type="radio" name={id} checked={activeDraft?.mode === 'skip'} onChange={() => changeDraft({ mode: 'skip' })} className="accent-primary" />
            Skip MLS video
          </label>
          {selection.selection.mode !== 'automatic' && <label className="flex items-center gap-2">
            <input type="radio" name={id} checked={activeDraft?.mode === 'automatic'} onChange={() => changeDraft({ mode: 'automatic' })} className="accent-primary" />
            {hasManualMlsLink ? 'Use the saved MLS link' : 'Use automatic selection'}
          </label>}
        </fieldset>
        {selectedFile && <label className="flex items-start gap-2 border-t pt-2 text-xs">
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
