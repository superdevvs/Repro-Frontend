import { usePageLoading } from '@/hooks/use-page-loading';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { SmsThreadList } from '@/components/messaging/sms/SmsThreadList';
import { SmsConversation } from '@/components/messaging/sms/SmsConversation';
import { SmsContactPanel } from '@/components/messaging/sms/SmsContactPanel';
import { SmsComposePane } from '@/components/messaging/sms/SmsComposePane';
import {
  getSmsThreads,
  getSmsSenders,
  getSmsThread,
  markSmsThreadRead,
  resumeSmsThreadAi,
  sendSms,
  sendSmsMessageToThread,
  updateSmsContact,
  updateSmsContactComment,
  getTemplates,
} from '@/services/messaging';
import type { SmsInboxScope, SmsContact, SmsThreadDetail, SmsThreadFilter, SmsThreadSummary } from '@/types/messaging';
import { useSmsRealtime } from '@/hooks/use-sms-realtime';
import { useMediaQuery } from '@/hooks/use-media-query';
import { Drawer, DrawerContent } from '@/components/ui/drawer';
import { toast } from '@/lib/sonner-toast';
import { getComposeErrorMessage } from '@/pages/messaging/emailComposeModel';
import type { SmsComposePayload } from '@/components/messaging/sms/SmsComposePane';
import { Skeleton } from '@/components/ui/skeleton';
import { parseSmsReaction } from '@/components/messaging/sms/smsReaction';
import { useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/components/auth/AuthProvider';
import { usePermissions } from '@/context/PermissionsContext';
import { canViewSystemSms } from '@/utils/messagingRoles';
import { SmsSenderSelect } from '@/components/messaging/sms/SmsSenderSelect';
import { MessageSquarePlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { sendSmsWithAttachments } from '@/services/messageMedia';
import { useSmsAttachmentDrafts } from '@/components/messaging/sms/useSmsAttachmentDrafts';
import { smsMessageAttachmentsKey, useSmsMessageAttachments } from '@/components/messaging/sms/useSmsMessageAttachments';
import type { SmsMessageDetail } from '@/types/messaging';

const NO_MESSAGES: SmsMessageDetail[] = [];

type AttachmentSendFailure = { response?: { status?: number; data?: { status?: unknown; message?: unknown; result?: { message?: unknown } } } };

/**
 * What a failed send with attachments means for the draft:
 * - `offline`: the request may or may not have arrived; repeating it with the same key is safe.
 * - `reserved`: the server kept the uploads with the unsent message, so the files must be uploaded again.
 * - `refused`: nothing was reserved; fix the draft and send again.
 */
const attachmentSendFailure = (error: unknown): { kind: 'offline' | 'reserved' | 'refused'; message?: string } => {
  const response = (error as AttachmentSendFailure | null)?.response;
  if (!response?.status) return { kind: 'offline' };
  const data = response.data ?? {};
  const message = [data.result?.message, data.message].find((value): value is string => typeof value === 'string' && value.length > 0);
  const reserved = data.result !== undefined || data.status === 'uncertain' || response.status === 409;
  return { kind: reserved ? 'reserved' : 'refused', message };
};

export default function SmsCenter() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const currentLocation = useRef(location.key);
  currentLocation.current = location.key;
  const { role, user, isImpersonating } = useAuth();
  const { can } = usePermissions();
  const canCall = !isImpersonating && can('voice-calls', 'view') && can('voice-calls', 'operate');
  const actorKey = `${user?.id}:${role}`;
  const currentActor = useRef(actorKey);
  currentActor.current = actorKey;
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const systemSmsAllowed = canViewSystemSms(role);
  const scope: SmsInboxScope = systemSmsAllowed && searchParams.get('scope') === 'system' ? 'system' : 'inbox';
  const requestedFilter = searchParams.get('filter');
  const filter: SmsThreadFilter = scope === 'inbox' && (requestedFilter === 'unanswered' || requestedFilter === 'my_recents')
    ? requestedFilter : 'all';
  const incoming = scope === 'inbox' && searchParams.get('incoming') === '1';
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [desktopThreadId, setDesktopThreadId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [senderChoices, setSenderChoices] = useState<Record<string, number>>({});
  const attachmentDrafts = useSmsAttachmentDrafts();
  const [attachmentNotices, setAttachmentNotices] = useState<Record<string, string[]>>({});
  // A send that lost its connection is repeated with the same key so the API can refuse a second text.
  const sendKeys = useRef<Record<string, { fingerprint: string; key: string }>>({});
  const composeOpen = searchParams.get('compose') === 'new';
  const currentCompose = useRef(composeOpen);
  currentCompose.current = composeOpen;
  const [contactDrawerOpen, setContactDrawerOpen] = useState(false);
  const [contactPanelOpen, setContactPanelOpen] = useState(false);
  const isMobile = useMediaQuery('(max-width: 1024px)');
  const requestedThreadId = searchParams.get('thread');
  const autoSelectThread = useRef(true);

  useEffect(() => {
    const timeout = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(timeout);
  }, [search]);

  const requestedLine = searchParams.get('line') ?? '';
  const line = /^\+\d{11,15}$/.test(requestedLine) ? requestedLine : '';
  const threadsKey = ['sms-threads', { userId: user?.id, role, scope, line, incoming, filter, search: debouncedSearch, page }];

  const threadsQuery = useQuery({
    queryKey: threadsKey,
    queryFn: () =>
      getSmsThreads({
        include_line_counts: role === 'superadmin' && scope === 'inbox' ? 1 : undefined,
        line: line || undefined,
        incoming: incoming ? 1 : undefined,
        filter: filter === 'all' ? undefined : filter,
        scope,
        search: debouncedSearch || undefined,
        page,
        per_page: 50,
      }),
  });

  const threads = useMemo(() => threadsQuery.data?.data ?? [], [threadsQuery.data?.data]);

  // On a phone the list is the home screen. The open thread comes only from
  // ?thread=, so Back (and the browser back gesture) can clear it and stay
  // cleared. Auto-selecting the first thread here reopened that conversation
  // the moment Back set the selection to null.
  // Desktop keeps a split view and adopts deep links. URL writes happen only
  // in navigation actions; a second synchronization effect can overwrite a
  // scope change with the previous render's URL.
  const activeThreadId = composeOpen ? null : isMobile ? requestedThreadId : desktopThreadId;
  const draftKey = `${user?.id}:${role}:${activeThreadId}`;
  const composerText = activeThreadId ? drafts[draftKey] ?? '' : '';
  const setComposerText = (value: string | ((previous: string) => string)) => {
    if (!activeThreadId) return;
    setDrafts(previous => ({ ...previous, [draftKey]: typeof value === 'function' ? value(previous[draftKey] ?? '') : value }));
  };

  // Read a deep link only when navigation changes it. Clearing the desktop
  // selection can render before the router removes the previous thread.
  useEffect(() => {
    if (!isMobile && !composeOpen && requestedThreadId) setDesktopThreadId(requestedThreadId);
  }, [isMobile, composeOpen, requestedThreadId]);

  useEffect(() => {
    if (isMobile || composeOpen) return;
    if (!requestedThreadId && autoSelectThread.current && !desktopThreadId && threads.length > 0) {
      setDesktopThreadId(threads[0].id);
    }
  }, [isMobile, composeOpen, threads, desktopThreadId, requestedThreadId, scope]);

  const openThread = (id: string) => {
    if (!isMobile) setDesktopThreadId(id);

    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('compose');
    nextParams.set('thread', id);
    setContactDrawerOpen(false);
    // Push so the browser or system back gesture returns to the list.
    setSearchParams(nextParams, { replace: !isMobile });
  };

  const closeThread = () => {
    const nextParams = new URLSearchParams(searchParams);
    if (!nextParams.has('thread')) return;
    nextParams.delete('thread');
    setSearchParams(nextParams, { replace: true });
  };

  const detailKey = ['sms-thread', activeThreadId, user?.id, role];
  const threadDetailQuery = useQuery({
    queryKey: detailKey,
    queryFn: () => (activeThreadId ? getSmsThread(activeThreadId) : null),
    enabled: !!activeThreadId,
  });

  const threadDetail = threadDetailQuery.data?.thread.id === activeThreadId ? threadDetailQuery.data : undefined;
  const draftAttachments = activeThreadId ? attachmentDrafts.itemsFor(draftKey) : [];
  const messageAttachments = useSmsMessageAttachments(activeThreadId, threadDetail?.messages ?? NO_MESSAGES, actorKey);
  const senderNumbersQuery = useQuery({
    queryKey: ['sms-senders', user?.id, role],
    queryFn: () => getSmsSenders(),
    enabled: role === 'superadmin',
    staleTime: 60_000,
  });
  const senderNumbers = senderNumbersQuery.data ?? [];
  const normalizeSender = (phone: string) => {
    const digits = phone.replace(/\D/g, '');
    return digits.length === 10 ? `1${digits}` : digits;
  };
  const conversationNumber = threadDetail?.thread.businessNumber;
  const conversationSender = conversationNumber
    ? senderNumbers.find(number => normalizeSender(number.phone_number) === normalizeSender(conversationNumber))
    : senderNumbers.find(number => number.is_default) ?? senderNumbers[0];
  const selectedSenderId = senderChoices[draftKey] ?? conversationSender?.id;
  const selectedSender = senderNumbers.find(number => number.id === selectedSenderId);
  const senderUnavailable = role === 'superadmin' && (senderNumbersQuery.isLoading || senderNumbersQuery.isError || !selectedSender);
  const callFrom = role === 'superadmin' ? (senderUnavailable ? undefined : selectedSender?.phone_number) : conversationNumber;
  // Only show the skeleton on the very first load (no cached/placeholder data).
  const showThreadSkeleton = threadDetailQuery.isLoading && !threadDetail;

  const templatesQuery = useQuery({
    queryKey: ['sms-templates'],
    queryFn: () => getTemplates({ channel: 'SMS' }),
    staleTime: 1000 * 60 * 5,
  });

  usePageLoading(!composeOpen && (threadsQuery.isLoading || threadDetailQuery.isLoading));

  const smsTemplates =
    templatesQuery.data?.map((template) => ({
      id: template.id,
      name: template.name,
      body_text: template.body_text,
    })) ?? [];

  const markReadMutation = useMutation({
    mutationFn: (threadId: string) => markSmsThreadRead(threadId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: threadsKey });
    },
  });
  const { mutate: markThreadRead } = markReadMutation;

  // Mark each thread read at most once per open. Previously this fired on every
  // render because markRead's onSuccess invalidates the thread list, which
  // re-rendered and re-triggered the effect — a runaway loop that flooded the
  // API with thousands of mark-read requests and exhausted browser connections.
  const lastReadRef = useRef<string | null>(null);
  useEffect(() => {
    if (!activeThreadId) { lastReadRef.current = null; return; }
    setContactPanelOpen(false);
    setContactDrawerOpen(false);
    const readKey = `${user?.id}:${role}:${activeThreadId}`;
    if (lastReadRef.current === readKey) return;
    lastReadRef.current = readKey;
    markThreadRead(activeThreadId);
  }, [activeThreadId, markThreadRead, user?.id, role]);

  const sendMutation = useMutation({
    mutationFn: async ({ body, threadId, senderId, attachmentIds, requestKey }: {
      body: string; threadId: string; draftKey: string; senderId?: number; actorKey: string; attachmentIds: string[]; requestKey?: string;
    }): Promise<Awaited<ReturnType<typeof sendSmsMessageToThread>>> => {
      // Text-only replies keep their original route.
      if (attachmentIds.length === 0 || !requestKey) return sendSmsMessageToThread(threadId, { body, sms_number_id: senderId });
      const sent = await sendSmsWithAttachments({
        request_key: requestKey, conversation_id: threadId, body, sender_id: senderId, attachment_ids: attachmentIds,
      });
      if (!sent.success) throw { response: { status: 422, data: sent } };
      return {
        message: sent.result?.message as SmsMessageDetail,
        thread: sent.result?.thread as SmsThreadSummary,
        failed: sent.result?.failed,
      };
    },
    onSuccess: (result, sent) => {
      queryClient.invalidateQueries({ queryKey: ['sms-threads'] });
      delete sendKeys.current[sent.draftKey];
      if (sent.attachmentIds.length > 0) {
        attachmentDrafts.clearSent(sent.draftKey, sent.attachmentIds);
        queryClient.invalidateQueries({ queryKey: [smsMessageAttachmentsKey] });
      }
      if (!mounted.current || currentActor.current !== sent.actorKey) return;
      setDrafts(previous => previous[sent.draftKey]?.trim() === sent.body ? { ...previous, [sent.draftKey]: '' } : previous);
      queryClient.invalidateQueries({ queryKey: ['sms-thread', sent.threadId] });
      if (result.thread?.id && result.thread.id !== sent.threadId) {
        queryClient.invalidateQueries({ queryKey: ['sms-thread', result.thread.id] });
      }
      setSenderChoices(previous => { const next = { ...previous }; delete next[sent.draftKey]; return next; });
      if (result.thread?.id && (result.thread.id !== sent.threadId || scope === 'system')) {
        const nextParams = new URLSearchParams(searchParams);
        nextParams.delete('scope');
        nextParams.delete('filter');
        nextParams.delete('incoming');
        if (line && result.thread?.businessNumber) nextParams.set('line', result.thread.businessNumber);
        nextParams.set('thread', result.thread.id);
        setSearchParams(nextParams, { replace: true });
        if (!isMobile) setDesktopThreadId(result.thread.id);
        setPage(1);
        setSearch('');
      }
      toast.success('Message sent');
      if (result.failed) {
        toast.warning(`${result.failed} ${result.failed === 1 ? 'person was' : 'people were'} not sent`);
      }
    },
    onError: (error, sent) => {
      const active = mounted.current && currentActor.current === sent.actorKey;
      if (sent.attachmentIds.length === 0) {
        if (active) toast.error('Unable to send message');
        return;
      }
      const failure = attachmentSendFailure(error);
      if (failure.kind === 'offline') {
        if (active) toast.error('Connection lost while sending. Select Send again; the message will not go out twice.');
        return;
      }
      delete sendKeys.current[sent.draftKey];
      if (failure.kind === 'reserved') {
        // The text stays in the draft; the files are uploaded again so it can be re-sent.
        attachmentDrafts.uploadAgain(sent.draftKey, sent.attachmentIds);
        queryClient.invalidateQueries({ queryKey: ['sms-thread', sent.threadId] });
        queryClient.invalidateQueries({ queryKey: [smsMessageAttachmentsKey] });
        if (active) toast.error(`${failure.message ?? 'The message was not sent.'} Check the conversation, then send again once the files finish attaching.`);
        return;
      }
      if (active) toast.error(failure.message ?? 'Unable to send message');
    },
  });

  const composeMutation = useMutation({
    mutationFn: ({ payload }: { payload: SmsComposePayload; actorKey: string; composeKey: string }) =>
      sendSms({
        to: payload.to,
        recipients: payload.recipients,
        group_ids: payload.group_ids,
        body_text: payload.bodyText,
        sms_number_id: payload.smsNumberId,
      }),
    onSuccess: (result, sentCompose) => {
      queryClient.invalidateQueries({ queryKey: ['sms-threads'] });
      if (!mounted.current || !currentCompose.current || currentActor.current !== sentCompose.actorKey || currentLocation.current !== sentCompose.composeKey) return;
      const sent = result.sent ?? 1;
      if (sent > 1) {
        toast.success(`Sent to ${sent} people`);
      } else {
        toast.success('Message sent');
      }
      if (result.failed) {
        toast.warning(`${result.failed} ${result.failed === 1 ? 'person was' : 'people were'} not sent`);
      }
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('compose');
      nextParams.delete('scope');
      nextParams.delete('filter');
      nextParams.delete('incoming');
      if (line && result.thread?.businessNumber) nextParams.set('line', result.thread.businessNumber);
      nextParams.delete('thread');
      if (result.thread?.id) {
        nextParams.set('thread', result.thread.id);
        queryClient.invalidateQueries({ queryKey: ['sms-thread', result.thread.id] });
      }
      autoSelectThread.current = false;
      setDesktopThreadId(result.thread?.id ?? null);
      setSearchParams(nextParams, { replace: true });
      setPage(1);
      setSearch('');
      setDebouncedSearch('');
    },
    onError: (error, sentCompose) => {
      if (mounted.current && currentCompose.current && currentActor.current === sentCompose.actorKey && currentLocation.current === sentCompose.composeKey) toast.error(getComposeErrorMessage(error, 'Unable to send message'));
    },
  });
  const composeSending = composeOpen && composeMutation.isPending && composeMutation.variables?.actorKey === actorKey && composeMutation.variables?.composeKey === location.key;
  const replySending = sendMutation.isPending && sendMutation.variables?.actorKey === actorKey;

  const resumeAiMutation = useMutation({
    mutationFn: (threadId: string) => resumeSmsThreadAi(threadId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sms-thread', activeThreadId] });
      queryClient.invalidateQueries({ queryKey: threadsKey });
      toast.success('AI replies resumed');
    },
    onError: () => toast.error('Unable to resume AI replies'),
  });

  const updateContactMutation = useMutation({
    mutationFn: (payload: Parameters<typeof updateSmsContact>[1]) => {
      if (!threadDetail?.contact) return Promise.reject();
      return updateSmsContact(threadDetail.contact.id, payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sms-thread', activeThreadId] });
      queryClient.invalidateQueries({ queryKey: threadsKey });
      toast.success('Contact updated');
    },
    onError: () => toast.error('Unable to update contact'),
  });

  const updateCommentMutation = useMutation({
    mutationFn: (comment: string) => {
      if (!threadDetail?.contact) return Promise.reject();
      return updateSmsContactComment(threadDetail.contact.id, comment);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sms-thread', activeThreadId] });
    },
  });

  const toggleContactAiMutation = useMutation({
    mutationFn: (enabled: boolean) => {
      if (!threadDetail?.contact) return Promise.reject();
      return updateSmsContact(threadDetail.contact.id, { sms_ai_enabled: enabled });
    },
    onSuccess: (contact) => {
      queryClient.setQueryData(detailKey, (prev: SmsThreadDetail | null | undefined) => {
        if (!prev) return prev;
        return {
          ...prev,
          contact,
          thread: {
            ...prev.thread,
            contactAiEnabled: contact.smsAiEnabled ?? null,
          },
        };
      });
      queryClient.invalidateQueries({ queryKey: threadsKey });
      toast.success(contact.smsAiEnabled ? 'AI replies enabled' : 'AI replies disabled');
    },
    onError: () => toast.error('Unable to update AI reply setting'),
  });

  useSmsRealtime({
    threadId: activeThreadId,
    includeSystem: systemSmsAllowed,
    personalOnly: role === 'photographer',
    userId: user?.id,
    onMessage: (message) => {
      if (!activeThreadId) return;
      queryClient.setQueryData(detailKey, (prev: SmsThreadDetail | null | undefined) => {
        if (!prev) return prev;
        if (prev.messages.some((existing) => existing.id === message.id)) return prev;
        return { ...prev, messages: [...prev.messages, message] };
      });
      if (message.reaction || parseSmsReaction(message.body, message.direction)) {
        // The original SMS may live in an older duplicate contact thread.
        // Fetch its server-verified target when a reaction arrives live.
        queryClient.invalidateQueries({ queryKey: ['sms-thread', activeThreadId] });
      }
    },
    onThreadUpdated: (updated) => {
      if (!updated.lastMessageAt && !updated.contact) {
        queryClient.invalidateQueries({ queryKey: ['sms-threads'] });
        if (updated.id) {
          queryClient.invalidateQueries({ queryKey: ['sms-thread', updated.id] });
        }
        return;
      }

      // Reapply the server's scope, search and pagination. Inserting a live
      // payload directly can put automated or nonmatching threads in this list.
      queryClient.invalidateQueries({ queryKey: ['sms-threads'] });
      if (updated.id === activeThreadId) queryClient.invalidateQueries({ queryKey: ['sms-thread', activeThreadId] });
    },
  });

  const handleSend = () => {
    const body = composerText.trim();
    if (!activeThreadId || senderUnavailable || sendMutation.isPending) return;
    if (draftAttachments.some(item => item.status !== 'ready')) return;
    if (!body && draftAttachments.length === 0) return;
    const senderId = role === 'superadmin' ? selectedSenderId : undefined;
    const attachmentIds = draftAttachments.map(item => item.id);
    let requestKey: string | undefined;
    if (attachmentIds.length > 0) {
      const fingerprint = JSON.stringify([activeThreadId, body, senderId ?? null, attachmentIds]);
      const pending = sendKeys.current[draftKey];
      requestKey = pending?.fingerprint === fingerprint ? pending.key : crypto.randomUUID();
      sendKeys.current[draftKey] = { fingerprint, key: requestKey };
    }
    setAttachmentNotices(previous => ({ ...previous, [draftKey]: [] }));
    sendMutation.mutate({ body, threadId: activeThreadId, draftKey, actorKey, senderId, attachmentIds, requestKey });
  };

  const handleContactUpdate = async (payload: Parameters<typeof updateSmsContact>[1]) => {
    if (!threadDetail?.contact) {
      toast.error('No contact selected');
      return;
    }
    await updateContactMutation.mutateAsync(payload);
  };

  const handleCommentUpdate = async (comment: string) => {
    await updateCommentMutation.mutateAsync(comment);
  };

  const conversationVisible = composeOpen || !!activeThreadId || !isMobile;
  const listVisible = !isMobile || (!activeThreadId && !composeOpen);

  const startCompose = () => {
    if (composeSending || composeOpen) return;
    autoSelectThread.current = false;
    setDesktopThreadId(null);
    setContactPanelOpen(false);
    setContactDrawerOpen(false);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('thread');
    nextParams.set('compose', 'new');
    setSearchParams(nextParams);
  };

  const closeCompose = () => {
    if (composeSending) return;
    autoSelectThread.current = false;
    setDesktopThreadId(null);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('compose');
    nextParams.delete('thread');
    setSearchParams(nextParams, { replace: true });
  };

  const changeInboxView = ({
    number = line, received = incoming, view = filter, nextScope = scope,
  }: { number?: string; received?: boolean; view?: SmsThreadFilter; nextScope?: SmsInboxScope }) => {
    if (composeSending || composeOpen || replySending) return;
    if (nextScope === 'system' && !systemSmsAllowed) return;
    const params = new URLSearchParams(searchParams);
    if (number) params.set('line', number);
    else params.delete('line');
    if (nextScope === 'system') params.set('scope', 'system');
    else params.delete('scope');
    if (received && nextScope === 'inbox') params.set('incoming', '1');
    else params.delete('incoming');
    if (view !== 'all' && nextScope === 'inbox') params.set('filter', view);
    else params.delete('filter');
    if (scope !== nextScope) {
      setSearch('');
      setDebouncedSearch('');
    }
    params.delete('thread');
    params.delete('compose');
    setContactPanelOpen(false);
    setContactDrawerOpen(false);
    autoSelectThread.current = false;
    setDesktopThreadId(null);
    setPage(1);
    setSearchParams(params, { replace: true });
  };

  return (
    <DashboardLayout>
      <div
        className={
          isMobile
            ? 'flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden bg-background'
            : 'flex h-[calc(100vh-5rem)] min-h-0 gap-0 overflow-hidden rounded-3xl border border-border/60 bg-muted/20 shadow-sm'
        }
      >
        {listVisible && (
          <div className="flex h-full min-h-0 w-full flex-1 flex-col lg:w-[20rem] lg:flex-none xl:w-[22rem] 2xl:w-[24rem]">
            <SmsThreadList
              threads={threads}
              activeThreadId={activeThreadId ?? undefined}
              lines={threadsQuery.data?.lines ?? []}
              line={line}
              incoming={incoming}
              lineViewDisabled={composeOpen || replySending}
              onLineViewChange={(number, received) => changeInboxView({ number, received })}
              filter={filter}
              onFilterChange={view => changeInboxView({ view })}
              search={search}
              onSearchChange={(value) => { setSearch(value); setPage(1); if (!value.trim()) setDebouncedSearch(''); }}
              onSelectThread={(id) => { if (!composeSending) openThread(id); }}
              onRefresh={() => threadsQuery.refetch()}
              onCompose={startCompose}
              navigationDisabled={composeSending}
              isRefreshing={threadsQuery.isFetching}
              scope={scope}
              canViewSystem={systemSmsAllowed}
              onScopeChange={(nextScope, view = 'all') => changeInboxView({ nextScope, view })}
              meta={threadsQuery.data?.meta}
              onPageChange={setPage}
              error={threadsQuery.isError}
            />
          </div>
        )}

        {conversationVisible ? (
          <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col">
            {composeOpen ? <SmsComposePane
              open
              onOpenChange={(open) => { if (!open) closeCompose(); }}
              onSend={(payload) => composeMutation.mutate({ payload, actorKey, composeKey: location.key })}
              sending={composeSending}
              templates={smsTemplates}
              senderNumbers={senderNumbers}
              senderNumbersLoading={senderNumbersQuery.isLoading}
              senderNumbersError={senderNumbersQuery.isError}
              onRetrySenderNumbers={() => void senderNumbersQuery.refetch()}
            /> : <>
            {showThreadSkeleton && (
              <div className="space-y-4 p-6">
                <Skeleton className="h-10 w-1/3" />
                <Skeleton className="h-[60vh] rounded-3xl" />
              </div>
            )}
            {threadDetailQuery.isError && <div role="alert" className="p-6 text-sm">Could not open this conversation. Choose another conversation or refresh the inbox.</div>}
            {!activeThreadId && <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-background px-6 text-center">
              <div className="mb-1 rounded-2xl bg-primary/10 p-4 text-primary"><MessageSquarePlus className="h-7 w-7" /></div>
              <h2 className="text-base font-semibold">Select a conversation</h2>
              <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">Choose a conversation from the inbox, or start a new message.</p>
              <Button onClick={startCompose} className="mt-2 rounded-full px-5"><MessageSquarePlus className="mr-2 h-4 w-4" />New SMS</Button>
            </div>}
            {threadDetail && (
              <div
                className={`flex min-h-0 flex-1 flex-col transition-opacity duration-150 ${
                  threadDetailQuery.isPlaceholderData && threadDetailQuery.isFetching ? 'opacity-60' : 'opacity-100'
                }`}
              >
                <SmsConversation
                thread={threadDetail.thread}
                contact={threadDetail.contact}
                messages={threadDetail.messages}
                calling={canCall ? { actorKey, from: callFrom, senderNumbers } : undefined}
                composerValue={composerText}
                onComposerChange={setComposerText}
                onSend={handleSend}
                sending={replySending}
                sendDisabled={senderUnavailable}
                messageAttachments={messageAttachments.attachments}
                messageAttachmentsLoading={messageAttachments.loading}
                draftAttachments={draftAttachments}
                onAttachFiles={(files) => {
                  const refused = attachmentDrafts.add(draftKey, files);
                  setAttachmentNotices(previous => ({ ...previous, [draftKey]: refused }));
                }}
                onRemoveAttachment={(key) => {
                  attachmentDrafts.remove(draftKey, key);
                  setAttachmentNotices(previous => ({ ...previous, [draftKey]: [] }));
                }}
                onRetryAttachment={(key) => attachmentDrafts.retry(draftKey, key)}
                attachUnavailableReason={isImpersonating ? 'Attachments are unavailable while you are viewing as another user.' : undefined}
                attachmentNotice={attachmentNotices[draftKey]}
                senderControl={role === 'superadmin' ? <SmsSenderSelect
                  compact
                  numbers={senderNumbers}
                  value={selectedSenderId}
                  onChange={id => setSenderChoices(previous => ({ ...previous, [draftKey]: id }))}
                  loading={senderNumbersQuery.isLoading}
                  error={senderNumbersQuery.isError}
                  onRetry={() => void senderNumbersQuery.refetch()}
                  disabled={replySending}
                /> : conversationNumber ? <p className="text-xs text-muted-foreground">Sending from {conversationNumber}</p> : undefined}
                isMobile={!!isMobile}
                onBack={closeThread}
                onOpenContact={() => {
                  if (isMobile) {
                    setContactDrawerOpen(true);
                  } else {
                    setContactPanelOpen(true);
                  }
                }}
                templates={smsTemplates}
                onSelectTemplate={(text) => setComposerText((prev) => (prev ? `${prev}\n${text}` : text))}
                onResumeAi={() => {
                  if (activeThreadId) {
                    resumeAiMutation.mutate(activeThreadId);
                  }
                }}
                resumingAi={resumeAiMutation.isPending}
                onToggleContactAi={(enabled) => toggleContactAiMutation.mutate(enabled)}
                togglingContactAi={toggleContactAiMutation.isPending}
              />
              </div>
            )}
            </>}
          </div>
        ) : (
          !listVisible && <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">Select a thread</div>
        )}

        {!isMobile && !composeOpen && contactPanelOpen && (
          <div className="hidden w-[320px] border-l border-border/70 xl:block">
            <SmsContactPanel
              contact={threadDetail?.contact}
              group={threadDetail?.thread.group}
              onUpdateContact={handleContactUpdate}
              onUpdateComment={handleCommentUpdate}
              onClose={() => setContactPanelOpen(false)}
            />
          </div>
        )}
      </div>

      {isMobile && (
        <Drawer open={contactDrawerOpen} onOpenChange={setContactDrawerOpen}>
          <DrawerContent className="h-[80vh]">
            <SmsContactPanel
              contact={threadDetail?.contact}
              group={threadDetail?.thread.group}
              onUpdateContact={handleContactUpdate}
              onUpdateComment={handleCommentUpdate}
              onClose={() => setContactDrawerOpen(false)}
            />
          </DrawerContent>
        </Drawer>
      )}

    </DashboardLayout>
  );
}
