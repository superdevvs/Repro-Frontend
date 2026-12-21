import { PageSearch } from '@/components/search/PageSearch';
import { pageSearchResults } from '@/components/search/pageSearchResults';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, Calendar, ChevronRight, CircleAlert, Headphones, Phone, RefreshCw, Search, Send } from 'lucide-react';
import { ReproAiIcon } from '@/components/icons/ReproAiIcon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { usePageLoading } from '@/hooks/use-page-loading';
import { useToast } from '@/hooks/use-toast';
import { usePermissions } from '@/context/PermissionsContext';
import { useAuth } from '@/components/auth/AuthProvider';
import { BusinessLineSelect } from '@/components/messaging/BusinessLineSelect';
import { sendSms } from '@/services/messaging';
import { addVoiceCallNote, getVoiceCall, getVoiceCalls } from '@/services/voice';
import type { VoiceCall } from '@/types/voice';
import CallNowButton from './workspace/CallNowButton';
import { CallsPagination } from './workspace/CallsPagination';
import TranscriptPanel from './workspace/TranscriptPanel';
import VoicemailPanel from './workspace/VoicemailPanel';
import { useCallSearch } from './workspace/useCallSearch';
import ScheduleVoiceCallDialog from './ScheduleVoiceCallDialog';
import { CallsAvatar, EmptyCalls } from './workspace/bits';
import {
  briefingText,
  callBusinessLine,
  callerInitials,
  callerName,
  callDirectionLabel,
  callOwnerLabel,
  formatClock,
  formatRelative,
  getCallPhone,
  inboxDetail,
  inboxFilterFor,
  inboxStatusLine,
  isLiveCall,
  needsReview,
  nextStepText,
  notesOf,
  relatedShoot,
  suggestedSms,
  type InboxFilter,
} from './workspace/callDisplay';

const filters: Array<{ id: InboxFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'unanswered', label: 'Unanswered' },
  { id: 'needs_attention', label: 'Needs attention' },
  { id: 'voicemail', label: 'Voicemail' },
];

export default function CallsInbox() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { can, isLoading: permissionsLoading } = usePermissions();
  const { user, role } = useAuth();
  const viewer = [user?.id, role];
  const canOperate = can('voice-calls', 'operate');
  const canSendSms = canOperate && can('messaging-sms', 'view');
  const selectedId = id ? Number(id) : null;
  const filter = (filters.some((item) => item.id === searchParams.get('filter')) ? searchParams.get('filter') : 'all') as InboxFilter;
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const search = searchParams.get('q') || '';
  const requestedLine = searchParams.get('line') ?? '';
  const line = /^\+\d{11,15}$/.test(requestedLine) ? requestedLine : '';
  const changeLine = (number: string) => {
    const next = new URLSearchParams(searchParams);
    if (number) next.set('line', number);
    else next.delete('line');
    next.delete('tab');
    next.set('page', '1');
    navigate(`/calls/inbox?${next}`, { replace: true });
  };
  const setSearch = (value: string) => setSearchParams((params) => { params.set('q', value); params.set('page', '1'); return params; }, { replace: true });
  const debounced = useCallSearch(search.trim());
  const setPage = (value: number) => setSearchParams((params) => { params.set('page', String(value)); return params; }, { replace: true });
  const setFilter = (value: InboxFilter) => setSearchParams((params) => { params.set('filter', value); params.set('page', '1'); return params; }, { replace: true });
  const [tab, setTab] = useState<'activity' | 'transcript' | 'notes'>(searchParams.get('tab') === 'transcript' ? 'transcript' : 'activity');
  const [composeMode, setComposeMode] = useState<'sms' | 'note'>('note');
  const [draft, setDraft] = useState('');
  const initializedComposer = useRef('');

  const list = useQuery({
    queryKey: ['voice-calls', 'inbox', viewer, line, filter, debounced, page],
    queryFn: () => getVoiceCalls({ per_page: 20, page, filter: inboxFilterFor(filter), search: debounced || undefined, line: line || undefined, include_lines: 1 }),
  });
  const attention = useQuery({
    queryKey: ['voice-calls', 'inbox-count', 'needs_attention', viewer, line],
    queryFn: () => getVoiceCalls({ per_page: 1, filter: 'needs_attention', line: line || undefined }),
  });
  const live = useQuery({
    queryKey: ['voice-calls', 'live-count', viewer, line],
    queryFn: () => getVoiceCalls({ per_page: 10, filter: 'live', line: line || undefined }),
    refetchInterval: 15000,
  });
  const selected = useQuery({
    queryKey: ['voice-call', selectedId, viewer],
    queryFn: () => getVoiceCall(selectedId as number),
    enabled: Number.isFinite(selectedId),
  });

  usePageLoading(list.isLoading || selected.isLoading);

  const rows = list.data?.data ?? [];
  const lines = list.data?.lines ?? [];
  const lineLabel = (item: VoiceCall) => {
    const number = callBusinessLine(item);
    return [lines.find(candidate => candidate.number === number)?.label, number].filter(Boolean).join(' ');
  };
  const filtering = !!debounced || !!line || filter !== 'all';
  const liveRows = live.data?.data ?? [];
  const attentionCount = attention.data?.total ?? 0;
  const attentionLabel = `${attentionCount} ${attentionCount === 1 ? 'conversation needs' : 'conversations need'} attention`;
  const liveCount = live.data?.total ?? liveRows.length;
  const liveLabel = live.data ? `Team queue: ${liveCount} live ${liveCount === 1 ? 'call' : 'calls'}` : 'Team queue';
  const detail = selected.data ?? rows.find((item) => item.id === selectedId);
  const call = detail && (!line || callBusinessLine(detail) === line) ? detail : null;

  useEffect(() => {
    if (!call) return;
    const key = `${call.id}:${composeMode}`;
    if (initializedComposer.current === key) return;
    initializedComposer.current = key;
    setDraft(composeMode === 'sms' ? suggestedSms(call) : '');
  }, [call, composeMode]);

  const phone = getCallPhone(call);
  const shoot = relatedShoot(call);
  const notes = notesOf(call);
  const activity = useMemo(() => buildActivity(call, notes), [call, notes]);

  const sendNote = useMutation({
    mutationFn: (body: string) => addVoiceCallNote(call!.id, body),
    onSuccess: (updated, sentBody) => {
      queryClient.setQueryData(['voice-call', updated.id, viewer], updated);
      queryClient.invalidateQueries({ queryKey: ['voice-calls'] });
      setDraft((current) => current.trim() === sentBody ? '' : current);
      toast({ title: 'Note saved' });
    },
    onError: (error) =>
      toast({ title: 'Could not save the note', description: error instanceof Error ? error.message : undefined, variant: 'destructive' }),
  });

  const sendReply = useMutation({
    mutationFn: (body: string) => sendSms({ to: phone, body_text: body }),
    onSuccess: (result, sentBody) => {
      if (result.message.status === 'FAILED' || result.message.status === 'CANCELLED') {
        toast({ title: 'Message was not sent', description: 'Your draft is still here. Review the message status before retrying.', variant: 'destructive' });
        return;
      }
      queryClient.invalidateQueries({ queryKey: ['voice-call', call?.id] });
      setDraft((current) => current.trim() === sentBody ? '' : current);
      toast({ title: result.message.status === 'SENT' || result.message.status === 'DELIVERED' ? 'Message sent' : 'Message queued' });
    },
    onError: (error) =>
      toast({ title: 'Could not send the message', description: error instanceof Error ? error.message : undefined, variant: 'destructive' }),
  });

  const onSubmit = () => {
    const body = draft.trim();
    if (!call || !body || !canOperate || (composeMode === 'sms' && !canSendSms)) return;
    if (composeMode === 'note') {
      sendNote.mutate(body);
      return;
    }
    if (!phone) {
      toast({ title: 'This call has no number to text', variant: 'destructive' });
      return;
    }
    sendReply.mutate(body);
  };

  return (
    <div className="calls-fill-page calls-inbox">
      <div className="calls-inbox-grid grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
        <div className={`calls-inbox-list ${selectedId ? 'hidden min-h-0 lg:flex lg:flex-col' : 'flex min-h-0 flex-col'}`}>
          <div className="calls-inbox-list-header">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <h2 className="min-w-0 truncate text-base font-semibold tracking-tight">Conversations</h2>
                <div className="flex shrink-0 items-center gap-1">
                  {attention.data && <span role="img" aria-label={attentionLabel} title={attentionLabel} className="calls-inbox-count calls-inbox-count-attention"><CircleAlert aria-hidden="true" className="h-3.5 w-3.5" /><span aria-hidden="true">{attentionCount}</span></span>}
                  <Link to="/calls/live" aria-label={liveLabel} title={liveLabel} className="calls-inbox-count calls-inbox-count-live"><Headphones aria-hidden="true" className="h-3.5 w-3.5" />{live.data && <span>{liveCount}</span>}</Link>
                </div>
              </div>
              <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0 rounded-full" aria-label="Refresh conversations" disabled={list.isFetching} onClick={() => void list.refetch()}><RefreshCw className={`h-4 w-4 ${list.isFetching ? 'animate-spin' : ''}`} /></Button>
            </div>
          <div className="mt-3 flex">
            <BusinessLineSelect line={line} lines={lines} onChange={changeLine} disabled={sendReply.isPending || sendNote.isPending} />
          </div>
          <div data-page-search-container className="relative mt-2">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--calls-muted)]" />
            <PageSearch scope="calls" scopeLabel="Calls inbox" searchId="calls" priority={20} filters={{ filter, line }} searchLoading={list.isFetching} searchError={list.isError} searchResults={pageSearchResults(rows, 'calls', `/calls/inbox/{id}?${searchParams}`)}
              value={search}
              aria-label="Search conversations"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, phone or transcript"
              className="calls-search pl-9"
            />
          </div>
          <div className="calls-filter-row calls-inbox-filters" aria-label="Conversation filters">
            {filters.map((item) => (
              <button key={item.id} type="button" className="calls-filter" data-active={filter === item.id} aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}>
                {item.label}
              </button>
            ))}
          </div>
          </div>
          <div key={`${line}-${filter}-${debounced}-${page}`} className="calls-scroll calls-conversation-results" aria-label="Conversation results" tabIndex={0}>
            {list.isLoading && <p role="status" className="p-4 text-sm text-[var(--calls-muted)]">Loading conversations…</p>}
            {rows.map((item) => (
              <button
                key={item.id}
                type="button"
                data-selected={item.id === selectedId}
                onClick={() => navigate(`/calls/inbox/${item.id}?${searchParams.toString()}`)}
                aria-current={item.id === selectedId ? 'true' : undefined}
                className="calls-item calls-conversation-row flex w-full flex-col gap-1.5 px-4 py-3 text-left"
              >
                <div className="flex items-center gap-3">
                  <CallsAvatar initials={callerInitials(item)} size={40} />
                  <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold tracking-tight">{callerName(item)}</span><span className="mt-0.5 block truncate text-sm text-[var(--calls-muted)]">{inboxDetail(item)} · {inboxStatusLine(item)}</span>
                    {callBusinessLine(item) && <span className="block truncate text-xs text-[var(--calls-muted)]">Line {lineLabel(item)}</span>}
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-[var(--calls-muted)]">{formatRelative(item.ended_at || item.started_at || item.created_at)}</span>
                </div>
                {item.voicemail && <p className="text-xs text-[var(--calls-muted)]">{item.voicemail.phone_number} · {item.voicemail.read_at ? 'Read' : 'Unread'} · {item.voicemail.duration_seconds ?? 0}s · {item.voicemail.state}{item.voicemail.resolved_at ? ' · Resolved' : ''}</p>}
              </button>
            ))}
            {list.isError && (
              <div role="alert" className="calls-panel p-4 text-sm text-[var(--calls-danger)]">
                Could not load conversations.
                <Button variant="outline" className="mt-3 calls-secondary" onClick={() => void list.refetch()}>
                  Try again
                </Button>
              </div>
            )}
            {!list.isLoading && !list.isError && rows.length === 0 && (
              <EmptyCalls fill icon={filtering ? 'search' : 'calls'} title={filtering ? 'No conversations match' : 'No calls yet'} description={filtering ? 'Try another search or filter.' : 'Your incoming and outgoing conversations will appear here.'} />
            )}
          </div>
          <CallsPagination label="Conversations" page={page} pages={list.data?.last_page} total={list.data?.total} count={rows.length} pending={list.isFetching} error={list.isError} onChange={setPage} />
          {liveRows[0] && (
            <Link to={`/calls/live/${liveRows[0].id}`} className="calls-inbox-live flex items-center gap-3 border-t border-[var(--calls-border)] bg-muted/30 p-3 text-sm">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--calls-surface)]">
                <Phone className="h-4 w-4 text-[var(--calls-brand)]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{callerName(liveRows[0])} is live</span>
                <span className="text-xs text-[var(--calls-muted)]">View conversation</span>
              </span>
              <ArrowUpRight className="h-4 w-4 text-[var(--calls-brand)]" />
            </Link>
          )}
        </div>

        <div className={`calls-scroll calls-inbox-detail ${!selectedId ? 'hidden lg:block' : ''}`} aria-label="Conversation detail">
          {selected.isError && (
            <div role="alert" className="calls-panel p-5 text-sm text-[var(--calls-danger)]">
              Could not load this conversation.
              <Button className="calls-secondary mt-3" onClick={() => void selected.refetch()}>Try again</Button>
            </div>
          )}
          {!call && !selected.isLoading && !selected.isError && (
            <EmptyCalls fill icon="conversations" title="Select a conversation" description="Choose a call to see its recap, transcript and next steps." />
          )}
          {call && (
            <div className="min-h-full overflow-hidden bg-background">
              <div className="flex flex-col gap-4 border-b border-[var(--calls-border)] p-4">
                <div className="lg:hidden">
                  <Button variant="ghost" className="h-11 px-2" onClick={() => navigate(`/calls/inbox?${searchParams.toString()}`)}>
                    Back to inbox
                  </Button>
                </div>
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="flex items-start gap-3">
                    <CallsAvatar initials={callerInitials(call)} size={40} />
                    <div>
                      <h3 className="text-lg font-semibold leading-7">{callerName(call)}</h3>
                      <p className="text-xs text-[var(--calls-muted)]">
                        {[phone, formatClock(call.started_at || call.created_at)].filter(Boolean).join(' · ')}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <span className="calls-chip calls-chip-neutral">{callDirectionLabel(call)}</span>
                        {callBusinessLine(call) && <span className="calls-chip calls-chip-neutral">Line {lineLabel(call)}</span>}
                        <span className="calls-chip calls-chip-neutral">Owner · {callOwnerLabel(call)}</span>
                        {call.recording_consent_given && <span className="calls-chip calls-chip-success">Recording consent received</span>}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <CallNowButton to={phone} from={call.voicemail?.phone_number} name={callerName(call)} reason={`Follow-up with ${callerName(call)}`} />
                    <ScheduleVoiceCallDialog
                      initialTargetPhone={phone}
                      initialReason={`Callback for ${callerName(call)}`}
                      trigger={<Button disabled={!canOperate} className="calls-secondary h-11 rounded-lg">Schedule callback</Button>}
                    />
                  </div>
                </div>
                {call.voicemail && <VoicemailPanel call={call} canOperate={canOperate} />}
                {shoot && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[var(--calls-subtle)] p-4">
                    <div className="flex items-start gap-3">
                      <Calendar className="mt-0.5 h-4 w-4 text-[var(--calls-muted)]" />
                      <div>
                        <p className="font-medium">{shoot.address}</p>
                        <p className="text-xs text-[var(--calls-muted)]">
                          {[shoot.scheduled_at ? new Date(shoot.scheduled_at).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : shoot.status, shoot.photographer?.name]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                    </div>
                    <Button asChild variant="outline" className="calls-secondary h-11 rounded-lg">
                      <Link to={`/shoots/${shoot.id}`}>Open shoot</Link>
                    </Button>
                  </div>
                )}
              </div>

              <div className="space-y-4 p-4">
                <div className="rounded-lg border border-border bg-muted/30 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="flex items-center gap-2 text-sm font-medium text-[var(--calls-ai)]">
                      <ReproAiIcon motion="off" className="h-4 w-4" />
                      Robbie brief
                    </p>
                    <span className="text-xs text-[var(--calls-muted)]">
                      {isLiveCall(call) ? 'Live' : formatClock(call.ended_at || call.started_at)}
                    </span>
                  </div>
                  <p className="mt-3 text-sm leading-6">{briefingText(call)}</p>
                  {nextStepText(call) && <p className="mt-3 text-sm text-[var(--calls-muted)]">Suggested next step: {nextStepText(call)}</p>}
                </div>

                <div className="flex items-center justify-between border-b border-[var(--calls-border)]">
                  {(['activity', 'transcript', 'notes'] as const).map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setTab(item)}
                      className={`px-1 pb-3 text-sm capitalize ${tab === item ? 'border-b-2 border-[var(--calls-brand)] text-[var(--calls-brand)]' : 'text-[var(--calls-muted)]'}`}
                    >
                      {item}
                    </button>
                  ))}
                </div>

                {tab === 'activity' && (
                  <div className="space-y-3">
                    {activity.map((item) => (
                      <div key={item.id} className="flex gap-3 text-sm">
                        <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[var(--calls-border)]" />
                        <div>
                          <p>{item.body}</p>
                          <p className="text-xs text-[var(--calls-muted)]">{item.meta}</p>
                        </div>
                      </div>
                    ))}
                    {activity.length === 0 && <p className="text-sm text-[var(--calls-muted)]">No activity captured for this call yet.</p>}
                  </div>
                )}
                {tab === 'transcript' && (
                  <TranscriptPanel call={call} />
                )}
                {tab === 'notes' && (
                  <div className="space-y-3">
                    {notes.map((note) => (
                      <div key={`${note.at}-${note.body}`} className="rounded-xl bg-[var(--calls-subtle)] p-3 text-sm">
                        <p>{note.body}</p>
                        <p className="mt-1 text-xs text-[var(--calls-muted)]">{[note.user_name, formatClock(note.at)].filter(Boolean).join(' · ')}</p>
                      </div>
                    ))}
                    {notes.length === 0 && <p className="text-sm text-[var(--calls-muted)]">No private notes yet.</p>}
                  </div>
                )}

                <div className="rounded-lg border border-border bg-background p-3">
                  <Textarea
                    value={draft}
                    disabled={!canOperate || (composeMode === 'sms' && !canSendSms)}
                    onChange={(event) => setDraft(event.target.value)}
                    placeholder={composeMode === 'note' ? 'Add a private note…' : `Reply to ${callerName(call).split(' ')[0] || 'the caller'}…`}
                    className="min-h-20 border-0 bg-transparent shadow-none"
                  />
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex gap-1" role="group" aria-label="Reply type"><button type="button" className="calls-filter" data-active={composeMode === 'note'} aria-pressed={composeMode === 'note'} onClick={() => setComposeMode('note')}>Private note</button><button type="button" className="calls-filter" data-active={composeMode === 'sms'} aria-pressed={composeMode === 'sms'} onClick={() => setComposeMode('sms')}>Message</button></div>
                    <div className="flex gap-2">
                      {composeMode === 'sms' && <Button disabled={!canOperate || !canSendSms} type="button" variant="outline" className="calls-ai h-11 rounded-lg" onClick={() => setDraft(suggestedSms(call))}>
                        Use recap draft
                      </Button>}
                      <Button
                        type="button"
                        className="calls-primary h-11 rounded-lg"
                        disabled={!canOperate || (composeMode === 'sms' && !canSendSms) || !draft.trim() || sendNote.isPending || sendReply.isPending}
                        onClick={onSubmit}
                      >
                        <Send className="h-4 w-4" />
                        {composeMode === 'note' ? 'Save note' : 'Send'}
                      </Button>
                    </div>
                  </div>
                  {!permissionsLoading && !canOperate && <p className="mt-2 text-xs text-[var(--calls-muted)]">You have read-only Calls access.</p>}
                  {!permissionsLoading && canOperate && composeMode === 'sms' && !canSendSms && <p className="mt-2 text-xs text-[var(--calls-muted)]">SMS access is required to send a message. You can still add private notes.</p>}
                </div>

                {(needsReview(call) || !isLiveCall(call)) && (
                  <Button asChild className="calls-primary h-11 w-full rounded-lg">
                    <Link to={`/calls/inbox/${call.id}/wrap-up${searchParams.size ? '?' + searchParams : ''}`}>
                      {canOperate && needsReview(call) ? 'Wrap up this conversation' : 'Review wrap-up'}
                      <ChevronRight className="h-4 w-4" />
                    </Link>
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function buildActivity(call: VoiceCall | null, notes: ReturnType<typeof notesOf>) {
  if (!call) return [];
  const items = [];
  if (call.live_transcript_preview || call.transcript) {
    items.push({
      id: 'quote',
      body: `“${(call.live_transcript_preview || call.transcript || '').split(/[.!?]/)[0]}”`,
      meta: `${call.disposition === 'voicemail' ? 'Voicemail' : 'Call'} · ${formatClock(call.ended_at || call.started_at)}`,
    });
  }
  if (call.summary) {
    items.push({ id: 'summary', body: call.summary, meta: call.summary_generated_at ? formatClock(call.summary_generated_at) : 'Recap' });
  }
  notes.forEach((note, index) => {
    items.push({ id: `note-${index}`, body: note.body, meta: [note.user_name, formatClock(note.at)].filter(Boolean).join(' · ') });
  });
  return items;
}
