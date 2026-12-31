import { EditHistory } from './EditHistory';
import { studioGenerationLabel } from '@/components/listing-studio/client/studioPresentation';
import { useEffect, useRef, type ReactNode } from 'react';
import { Check, CornerDownRight, InfinityIcon, Scan, Sparkles, X } from 'lucide-react';
import { canStartEdit, currentRecipe, defaultSettings, editAllowanceLabel, editLabels, editWorking, sameEditSettings, type EditJob } from '@/services/lightboxAiEdits';
import type { LightboxAiSession } from './useLightboxAiEdits';
import { EditOptions } from './EditOptions';
import { SceneSelector } from './SceneSelector';

export function EditSidebar({ session, onStarted, onReview, onMark, marking, reviewing, batchFooter, canMark = true }: { session: LightboxAiSession; onStarted: () => void; onReview: (job: EditJob) => void; onMark: (detectItems?: boolean) => void; marking: boolean; reviewing: boolean; batchFooter?: ReactNode; canMark?: boolean }) {
  const { catalog, selection, busy, error, connectionError, parent } = session;
  const catalogReady = Boolean(catalog);
  const presets = useRef<HTMLDivElement>(null);
  const options = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (selection === 'holiday') options.current?.scrollIntoView?.({ block: 'nearest' });
  }, [selection, catalogReady]);
  useEffect(() => {
    const rail = presets.current;
    if (!rail) return;
    function revealSelection() {
      if (!rail || !rail.clientWidth || rail.scrollWidth <= rail.clientWidth) return;
      const card = rail.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (!card) return;
      const bounds = rail.getBoundingClientRect();
      const item = card.getBoundingClientRect();
      if (item.left < bounds.left) rail.scrollLeft += item.left - bounds.left;
      else if (item.right > bounds.right) rail.scrollLeft += item.right - bounds.right;
    }
    revealSelection();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(revealSelection);
    observer?.observe(rail);
    return () => observer?.disconnect();
  }, [selection, catalogReady]);
  if (!catalog) return <section className="ai-edit-loading" role="status">{connectionError || 'Loading AI edits…'}
    {connectionError && <button type="button" onClick={session.refresh}>Check again</button>}</section>;
  // Keep the limited-time preset visible on the first screen of the mobile rail.
  const tools = catalog.tools.filter(tool => catalog.scene.tools.includes(tool.id))
    .sort((a, b) => Number(b.id === 'holiday') - Number(a.id === 'holiday'));
  const chosen = tools.find(tool => tool.id === selection);
  const matching = chosen ? catalog.jobs.filter(job => job.tool === chosen.id && job.source_version === catalog.source.version && (job.parent_id ?? null) === (parent?.id ?? null)
    && (!catalog.source.signature || job.source_signature === catalog.source.signature)
    && currentRecipe(job, chosen, catalog.scene)
    && sameEditSettings(job.settings, session.settings)) : [];
  const pending = matching.some(editWorking);
  const viewExisting = !session.variation && matching.find(job => job.has_preview && ['ready', 'published'].includes(job.status));
  const areaCount = session.settings.regions?.length ?? 0;
  const needsLawn = selection === 'green-grass' && matching.some(job => job.status === 'failed' && job.needs_regions);
  const hasSelection = Boolean(areaCount || session.settings.auto_mask);
  const requiresArea = (selection === 'declutter' || needsLawn) && !hasSelection;
  const canStart = !session.videoLocked && canStartEdit(chosen) && !pending && !busy && !connectionError && !requiresArea && !marking;
  const showOptions = !session.videoLocked && !pending && !connectionError && chosen?.quota_exhausted && session.offer;
  const ordered = catalog.destination === 'review';
  const modeLocked = busy || marking || reviewing || catalog.jobs.some(editWorking);
  // Every preset includes the same shared balance on top of its own allowance.
  const preset = catalog.tools[0];
  const shared = !ordered && preset && !preset.unlimited && preset.included_remaining != null
    ? preset.remaining - preset.included_remaining : 0;
  const note = ordered && chosen?.quota_exhausted ? 'All ordered photos have drafts or results. Review existing edits.' : chosen && (!chosen.unlimited && chosen.remaining === 0 && chosen.quota_exhausted !== false ? (chosen.shared_remaining != null ? 'Your shared generation credits have been used.' : chosen.resets_at ? 'Allowance resets ' + new Date(chosen.resets_at).toLocaleDateString() + '.' : 'Free allowance used.')
    : !chosen.enabled ? chosen.reason || 'This edit is currently unavailable.' : null);
  return <div className="ai-edit-panel">
    <div className="ai-edit-scroll">
      {catalog.can_switch_mode && !batchFooter && <div className="ai-edit-mode" role="group" aria-label="Edit mode">
        <button type="button" disabled={modeLocked} aria-pressed={ordered} onClick={() => session.switchMode('ordered')}>Booked edits</button>
        <button type="button" disabled={modeLocked} aria-pressed={!ordered} onClick={() => session.switchMode('review')}>Edit photo</button>
      </div>}
      {catalog.source.kind === 'review' && <p className="ai-edit-mode-note">
        Previews use your staff allowance. Saving updates this photo in Edited without releasing it to the client.
      </p>}
      {ordered && <div className="ai-edit-mode-note">
        {!catalog.can_switch_mode && <strong>Prepare in Listing Studio</strong>}
        <p>Private until released. No client credits used.</p>
        {catalog.tools.map(tool => <p key={tool.id}>{tool.order_label} · {tool.remaining} of {tool.limit} available</p>)}
      </div>}
      <div className="ai-edit-context"><h3 className="ai-mobile-presets-title">Presets</h3><SceneSelector session={session} />
        {parent && <button className="ai-parent-chip" type="button" onClick={() => session.changeParent(undefined)} title="Return to original photo">
          <CornerDownRight aria-hidden />{editLabels[parent.tool]}<X aria-hidden /></button>}
      </div>
      {shared > 0 && <p className="px-3 pb-2 text-xs leading-5">
        Each preset total includes the same <strong>{studioGenerationLabel(shared)}</strong>.
      </p>}
      <div ref={presets} className="ai-card-grid" role="group" aria-label="Photo edits">
        {tools.map(tool => <button type="button" className="ai-edit-card" key={tool.id} aria-pressed={selection === tool.id}
          aria-label={tool.label + ', ' + editAllowanceLabel(tool)}
          data-unavailable={!canStartEdit(tool)} disabled={busy} onClick={() => {
            session.select(tool.id);
            if (!batchFooter && tool.quota_exhausted && !catalog.jobs.some(job => job.tool === tool.id && (job.has_preview || editWorking(job)))) session.offer?.(tool.id, parent?.id, selection === tool.id ? session.settings : defaultSettings(tool.id));
          }}>
          <span className="ai-card-art"><img src={'/images/lightbox-edits/' + (tool.id === 'golden-hour'
            ? 'golden-hour-' + (catalog.scene.scene === 'interior' ? 'interior' : 'exterior') : tool.id) + '.webp'} alt="" width={142} height={97} />
            {tool.id === 'holiday' && <span className="absolute left-1 top-1 rounded bg-emerald-900 px-1.5 py-0.5 text-[10px] text-white">Seasonal</span>}
            <span className="ai-card-balance" aria-hidden title={editAllowanceLabel(tool)}>
              {tool.unlimited && <InfinityIcon size={15} />}
              {tool.shared_remaining ?? (tool.unlimited ? null : tool.remaining + '/' + tool.limit)}
            </span>
            {selection === tool.id && <span className="ai-card-check"><Check aria-hidden /></span>}
          </span><span className="ai-card-name">{tool.label}</span>
        </button>)}
      </div>
      {!tools.length && <p className="ai-edit-note">Choose the scene and visible features to see suitable edits.</p>}
      {chosen && <div className="ai-edit-options" ref={options}><EditOptions tool={chosen} settings={session.settings} onChange={session.setSettings} busy={busy} />
        {needsLawn && !hasSelection && <p className="ai-edit-note">The lawn boundary was unclear. Mark the lawn to retry. Your preview credit was returned.</p>}
        {(selection === 'declutter' || selection === 'virtual-staging' || selection === 'green-grass' || selection === 'sky-replacement') && <div className="ai-area-option">
          <span>{selection === 'declutter' ? 'Objects to remove' : selection === 'green-grass' ? 'Lawn area' : selection === 'sky-replacement' ? 'Sky area' : 'Staging area'}<small>{marking ? 'Selecting on photo…' : session.settings.auto_mask ? (areaCount ? 'Automatic + manual areas' : 'Automatically selected') : areaCount ? areaCount + (areaCount === 1 ? ' area marked' : ' areas marked') : selection === 'declutter' ? 'Mark at least one area' : selection === 'green-grass' || selection === 'sky-replacement' ? 'Automatic' : 'Entire photo'}</small></span>
          <div className="ai-mark-actions">
            {selection === 'declutter' && !hasSelection && <button type="button" disabled={!canMark || busy || marking || !canStartEdit(chosen)}
              onClick={() => onMark(true)}><Sparkles aria-hidden />Auto-select items</button>}
            <button type="button" disabled={!canMark || busy || marking || !canStartEdit(chosen)} onClick={() => onMark()}><Scan aria-hidden />{marking ? 'Selecting…' : hasSelection ? 'Change areas' : selection === 'green-grass' ? 'Mark lawn' : selection === 'sky-replacement' ? 'Mark sky' : 'Mark areas'}</button>
          </div>
        </div>}
        {note && <p className="ai-edit-note">{note}</p>}</div>}
      {session.path && catalog.jobs.length > 0 && <EditHistory path={session.path} jobs={catalog.jobs} tools={catalog.tools}
        choose={job => { session.selectJob(job.id); if (job.has_preview) onReview(job); }} />}
    </div>
    {batchFooter ?? <div className="ai-edit-footer">
      {(error || connectionError) && <p role="alert">{error || 'Reconnecting to check your edits…'}</p>}
      {session.variation && !ordered && <p>Another variation uses one {chosen?.label.toLowerCase()} credit.</p>}
      <button type="button" className="ai-primary" disabled={viewExisting || showOptions ? (busy || marking) : !canStart}
        onClick={async () => { if (viewExisting) { onReview(viewExisting); return; } if (showOptions && chosen) { showOptions(chosen.id); return; } if (await session.start()) onStarted(); }}>
        <Sparkles aria-hidden />{viewExisting ? 'View edited' : busy ? 'Working…' : pending ? 'Edit in progress' : showOptions ? 'See generation options' : 'Preview edit'}</button>
    </div>}
  </div>;
}
