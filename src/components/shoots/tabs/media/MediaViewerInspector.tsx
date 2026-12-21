import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react';
import { ArrowUp, ChevronDown, ChevronUp, Info, Loader2, MessageCircle, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { formatViewerDateTime, getRequestStatusClassName } from './mediaViewerTypes';
import type { MediaViewerModel } from './MediaViewerActions';
import { useEditActivity } from './aiEdits/useEditActivity';

export function MediaViewerInspector({ ordered, model, mobileOpen, setMobileOpen, aiPanel, aiActive = false, setAiActive, stageOwnsFocus, mobileAiButton }: {
  model: MediaViewerModel; mobileOpen: boolean; setMobileOpen: (open: boolean) => void;
  ordered?: boolean; aiPanel?: ReactNode; aiActive?: boolean; setAiActive?: (value: boolean) => void;
  stageOwnsFocus: boolean; mobileAiButton: RefObject<HTMLButtonElement>;
}) {
  const { currentFile, fileComments, showFileDetails, setShowFileDetails, detailRows, relatedRequests, requestsLoading,
    canInteractSingleMedia, onAddComment, commentDraft, setCommentDraft, shoot } = model;
  const id = useId();
  const opener = useRef<HTMLButtonElement | null>(null);
  const inspector = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (mobileOpen && !wasOpen.current) {
      inspector.current?.querySelector<HTMLButtonElement>('[aria-selected=true]')?.focus({ preventScroll: true });
    } else if (!mobileOpen && wasOpen.current && !stageOwnsFocus) {
      (opener.current ?? mobileAiButton.current)?.focus({ preventScroll: true });
    }
    wasOpen.current = mobileOpen;
  }, [mobileOpen, stageOwnsFocus, mobileAiButton]);
  const initials = (name: string) => name.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  const canComment = canInteractSingleMedia && Boolean(onAddComment);
  const tab = aiActive ? 'ai' : showFileDetails ? 'details' : 'comments';
  const select = (value: string) => { setAiActive?.(value === 'ai'); if (value !== 'ai') setShowFileDetails(value === 'details'); };
  const tabs = aiPanel ? ['ai', 'comments', 'details'] : ['comments', 'details'];
  const running = useEditActivity()?.running || undefined;
  const editIcon = running ? <Loader2 aria-hidden className="media-viewer-tab-spinner" /> : <Sparkles aria-hidden />;
  return <div className="media-viewer-information">
    <div className="media-viewer-mobile-information">
      {aiPanel && <button ref={mobileAiButton} type="button" className="media-viewer-ai-trigger" aria-label={ordered ? 'Prepare in Listing Studio' : 'Open AI edits'} aria-expanded={mobileOpen && aiActive} aria-controls={`${id}-information`} aria-busy={running} aria-description={running && 'AI work in progress'}
        onClick={event => { opener.current = event.currentTarget; select('ai'); setMobileOpen(true); }}>{editIcon}{ordered ? 'Listing Studio' : 'AI edits'}</button>}
      <button type="button" aria-label="Open image comments" aria-expanded={mobileOpen && tab === 'comments'} aria-controls={`${id}-information`} onClick={event => { opener.current = event.currentTarget; select('comments'); setMobileOpen(true); }}><MessageCircle aria-hidden />Comments <span>{Number(currentFile.comment_count ?? fileComments.length)}</span></button>
      <button type="button" aria-label="Open image info" aria-expanded={mobileOpen && tab === 'details'} aria-controls={`${id}-information`} onClick={event => { opener.current = event.currentTarget; select('details'); setMobileOpen(true); }}><Info aria-hidden />Info <ChevronUp aria-hidden /></button>
    </div>
    <aside ref={inspector} id={`${id}-information`} className="media-viewer-inspector" data-mobile-open={mobileOpen} aria-label="Image discussion and details">
    <div className="media-viewer-inspector-tabs" role="tablist" aria-label="Image information">
      {tabs.map((value, index) => <button key={value} type="button" id={`${id}-${value}`} className={value === 'ai' ? 'ai-inspector-tab' : undefined}
        role="tab" aria-selected={tab === value} aria-controls={`${id}-panel`} aria-busy={value === 'ai' ? running : undefined} aria-description={value === 'ai' && running ? 'AI work in progress' : undefined} tabIndex={tab === value ? 0 : -1} onClick={() => select(value)}
        onKeyDown={event => {
          const offset = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
          if (!offset && !['Home', 'End'].includes(event.key)) return;
          event.preventDefault(); event.stopPropagation();
          const next = event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs[tabs.length - 1] : tabs[(index + offset + tabs.length) % tabs.length];
          select(next); document.getElementById(`${id}-${next}`)?.focus();
        }}>
        {value === 'comments' ? <>Comments <span>{Number(currentFile.comment_count ?? fileComments.length)}</span></> :
          value === 'details' ? 'Info' : <>{editIcon}{ordered ? 'Listing Studio' : 'AI edits'}</>}
      </button>)}
      <button type="button" className="media-viewer-mobile-info-close" aria-label="Close image information" onClick={() => setMobileOpen(false)}><ChevronDown aria-hidden /></button>
    </div>
    {aiActive ? <div className="ai-edit-tabpanel" id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-ai`}>{aiPanel}</div> :
    <div className="media-viewer-discussion" id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${showFileDetails ? 'details' : 'comments'}`} tabIndex={0}>
      {showFileDetails ? <>
        <dl className="media-viewer-details">{detailRows.map(row => <div key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}</dl>
        {(relatedRequests.length > 0 || requestsLoading) && <section className="media-viewer-history" aria-label="Revision history">
          <h3>Revision history</h3>
          {requestsLoading ? <p className="text-white/55">Loading request history…</p> : relatedRequests.map(request => <article key={request.id} className="media-viewer-note">
            <Badge className={`${getRequestStatusClassName(request.status)} border capitalize`}>{String(request.status || 'open').replace(/-/g, ' ')}</Badge>
            <p className="mt-2 text-xs text-white/55">{request.raisedBy?.name || 'Client request'}{request.assignedToRole && ` · Assigned to ${request.assignedToRole}`}</p>
            <p className="mt-2 whitespace-pre-wrap break-words">{request.note}</p>
            <time>{formatViewerDateTime(request.updatedAt || request.createdAt)}</time>
          </article>)}
          {shoot?.issuesResolvedAt && <p className="text-emerald-200">Issues resolved · {formatViewerDateTime(shoot.issuesResolvedAt)}</p>}
          {shoot?.submittedForReviewAt && <p className="text-blue-200">Submitted for review · {formatViewerDateTime(shoot.submittedForReviewAt)}</p>}
        </section>}
      </> : fileComments.length ? fileComments.slice().reverse().map((comment, index) => <article key={`${comment.timestamp ?? comment.comment}-${index}`} className="media-viewer-comment">
        <span className="media-viewer-avatar" aria-hidden>{initials(comment.author || 'Team note')}</span>
        <div className="media-viewer-note"><h3>{comment.author || 'Team note'}</h3><p>{comment.comment}</p><time>{formatViewerDateTime(comment.timestamp)}</time></div>
      </article>) : <div className="media-viewer-no-comments"><MessageCircle aria-hidden /><p>No comments yet</p><span>{canComment ? 'Start a conversation about this image.' : 'Comments for this image appear here.'}</span></div>}
    </div>}
    {!aiActive && !showFileDetails && canComment && <form className="media-viewer-composer" onSubmit={event => { event.preventDefault(); if (!commentDraft.trim()) return; onAddComment?.(currentFile.id, commentDraft); setCommentDraft(''); }}>
      <label htmlFor={`${id}-comment`}><MessageCircle aria-hidden />Add to the conversation</label>
      <div className="media-viewer-compose-box">
        <Textarea id={`${id}-comment`} value={commentDraft} onChange={event => setCommentDraft(event.target.value)} placeholder="Write a comment about this photo…" aria-label="Comment for this image" />
        <div><Button type="button" variant="ghost" size="sm" onClick={() => setCommentDraft('')} disabled={!commentDraft.trim()}>Clear</Button><Button type="submit" size="sm" disabled={!commentDraft.trim()}>Post <ArrowUp className="h-3.5 w-3.5" /></Button></div>
      </div>
    </form>}
    {!aiActive && <p className="media-viewer-inspector-foot"><MessageCircle aria-hidden />Notes stay with this image</p>}
    </aside>
  </div>;
}
