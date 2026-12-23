import { useEffect, useState } from 'react';
import { apiClient } from '@/services/api';
import { normalizeApiError } from '@/services/apiError';
import { lightboxAiEdits, type EditSettings } from '@/services/lightboxAiEdits';
import type { StudioAccount, StudioCatalog, StudioOrder, StudioService } from '@/types/listingStudioClient';
import { StudioNewEdit } from '@/components/listing-studio/client/StudioNewEdit';
import { holidaySettings } from '@/lib/studioHoliday';
import { prepareStudioPhoto } from './prepareStudioPhoto';
import type { LimitSource } from './useGenerationLimit';

export function StudioLimitOrder({ source, service, settings, accountId, account, catalog, onBack, onCreated, onBusyChange }: {
  source: LimitSource; service: StudioService; settings?: EditSettings; accountId: string; account: StudioAccount; catalog: StudioCatalog;
  onBusyChange: (busy: boolean) => void; onBack: () => void; onCreated: (order: StudioOrder) => void;
}) {
  const [size, setSize] = useState<string>();
  const [file, setFile] = useState<File>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    async function prepare() {
      const signal = controller.signal;
      const blob = source.parentId
        ? await lightboxAiEdits.image(source.path, source.parentId, 'download', signal)
        : (await apiClient.get<Blob>('/images/' + encodeURIComponent(source.fileId) + '/download/original', { responseType: 'blob', signal, timeout: 60000 })).data;
      if (signal.aborted) return;
      const prepared = await prepareStudioPhoto(blob, source.name, source, catalog.uploadConstraints, signal);
      if (source.signature) {
        const current = await lightboxAiEdits.catalog(source.path, source.parentId, source.stack ?? [], signal);
        if (current.source.signature !== source.signature) { setError('The source photo changed. Reopen it to start a Studio order.'); return; }
      }
      if (!signal.aborted) { setFile(prepared.file); setSize(prepared.size); }
    }
    void prepare().catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error && !('response' in cause) ? cause.message : normalizeApiError(cause).message); });
    return () => controller.abort();
  }, [source, catalog.uploadConstraints, attempt]);
  if (!file) return <div className="generation-limit-choices">{error ? <p role="alert">{error} <button type="button" onClick={() => setAttempt(n => n + 1)}>Try again</button></p> : <p role="status">Opening your photo…</p>}
    <button type="button" onClick={onBack}>Back to options</button></div>;
  return <>{size && <p role="status">Studio will use a {size} copy of this photo.</p>}<StudioNewEdit accountId={accountId} account={account} catalog={catalog} initialFile={file} initialService={service}
    initialHoliday={service === 'holiday' ? holidaySettings(settings) : undefined}
    onBusyChange={onBusyChange} initialRoom={settings?.room_type} initialStyle={settings?.style} onCancelRevision={onBack} onBack={onBack} onCreated={onCreated} /></>;
}
