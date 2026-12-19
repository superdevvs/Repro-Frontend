import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, Pause, Phone, UserRound } from 'lucide-react';
import type { SmsContact, SmsMessageDetail, SmsThreadSummary } from '@/types/messaging';
import { SmsComposer } from './SmsComposer';
import { SmsMessageBubble } from './SmsMessageBubble';
import { smsCallTarget, type SmsCalling } from './smsCall';
import NewCallDialog from '@/pages/voice/workspace/NewCallDialog';
import { format, formatDistanceToNow } from 'date-fns';
import { useEffect, useRef, type ReactNode } from 'react';
import { buildSmsConversation, type SmsConversationItem } from './smsReaction';
import type { MessageMediaFile } from '@/services/messageMedia';
import type { DraftAttachment } from './useSmsAttachmentDrafts';

interface SmsConversationProps {
  thread?: SmsThreadSummary;
  contact?: SmsContact;
  messages: SmsMessageDetail[];
  calling?: SmsCalling;
  composerValue: string;
  onComposerChange: (value: string) => void;
  onSend: () => void;
  sending?: boolean;
  isMobile?: boolean;
  onBack?: () => void;
  onOpenContact?: () => void;
  templates?: Array<{ id: string | number; name: string; body_text?: string }>;
  onSelectTemplate?: (template: string) => void;
  onResumeAi?: () => void;
  resumingAi?: boolean;
  onToggleContactAi?: (enabled: boolean) => void;
  togglingContactAi?: boolean;
  senderControl?: ReactNode;
  sendDisabled?: boolean;
  /** Attachments of the listed messages by message id; undefined while loading. */
  messageAttachments?: Record<string, MessageMediaFile[]>;
  messageAttachmentsLoading?: boolean;
  draftAttachments?: DraftAttachment[];
  onAttachFiles?: (files: File[]) => void;
  onRemoveAttachment?: (key: string) => void;
  onRetryAttachment?: (key: string) => void;
  attachUnavailableReason?: string;
  attachmentNotice?: string[];
}

export const SmsConversation = ({
  thread,
  contact,
  messages,
  calling,
  composerValue,
  onComposerChange,
  onSend,
  sending,
  isMobile,
  onBack,
  onOpenContact,
  templates,
  onSelectTemplate,
  onResumeAi,
  resumingAi,
  onToggleContactAi,
  togglingContactAi,
  senderControl,
  sendDisabled,
  messageAttachments,
  messageAttachmentsLoading,
  draftAttachments = [],
  onAttachFiles,
  onRemoveAttachment,
  onRetryAttachment,
  attachUnavailableReason,
  attachmentNotice,
}: SmsConversationProps) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const attachmentsPending = draftAttachments.some((item) => item.status !== 'ready');
  const nothingToSend = !composerValue.trim() && draftAttachments.length === 0;
  // Bubbles grow when their attachments arrive. Follow that once per change in
  // which messages carry files, not on every background refresh.
  const messagesWithAttachments = messages.filter((message) => messageAttachments?.[message.id]?.length).length;

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, messagesWithAttachments]);

  if (!thread) {
    return (
      <div className="flex flex-1 items-center justify-center text-muted-foreground">
        <div className="text-center">
          <UserRound className="mx-auto mb-4 h-10 w-10 opacity-30" />
          <p>Select a conversation to get started.</p>
        </div>
      </div>
    );
  }

  const name = thread.group?.name || contact?.name || contact?.primaryNumber || 'Unknown contact';
  const subtitle = thread.group
    ? `${thread.group.memberCount} ${thread.group.memberCount === 1 ? 'person' : 'people'}`
    : contact?.email || contact?.primaryNumber;
  const target = smsCallTarget(thread, messages, contact, calling);
  const callAction = target && (
    <NewCallDialog
      key={`${target.actorKey}:${thread.id}:${target.to}:${target.from}`}
      initialTo={target.to}
      initialFrom={target.from}
      smsContact={{ name: target.name, actorKey: target.actorKey }}
      trigger={
        <Button
          type="button"
          aria-label={`Call ${target.name || target.to}`}
          variant={isMobile ? 'ghost' : 'outline'}
          size={isMobile ? 'icon' : 'sm'}
          className={isMobile ? 'h-11 w-11 shrink-0' : undefined}
        >
          <Phone className="h-4 w-4" aria-hidden="true" />
          {!isMobile && 'Call'}
        </Button>
      }
    />
  );

  const grouped = buildSmsConversation(messages).reduce<Array<{ date: string; items: SmsConversationItem[] }>>((acc, item) => {
    const { message } = item;
    const date = message.sentAt ? format(new Date(message.sentAt), 'PPP') : 'Unknown';
    const existing = acc.find((entry) => entry.date === date);
    if (existing) {
      existing.items.push(item);
    } else {
      acc.push({ date, items: [item] });
    }
    return acc;
  }, []);

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-background">
      {isMobile ? (
        <div className="flex h-14 shrink-0 items-center gap-0.5 border-b border-border/70 px-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onBack}
            aria-label="Back to messages"
            className="h-11 w-11 shrink-0"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <button type="button" onClick={onOpenContact} className="min-w-0 flex-1 px-1 text-left">
            <p className="truncate text-sm font-semibold leading-tight">{name}</p>
            {subtitle && <p className="truncate text-xs text-muted-foreground">{subtitle}</p>}
          </button>
          {callAction}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onOpenContact}
            aria-label="Contact details"
            className="h-11 w-11 shrink-0"
          >
            <UserRound className="h-5 w-5" />
          </Button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 border-b border-border/70 p-4">
          <div className="min-w-0">
            <p className="truncate text-base font-semibold">{name}</p>
            <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
            <div className="mt-1 flex flex-wrap gap-1">
              {contact?.tags?.map((tag) => (
                <Badge key={tag} variant="secondary" className="text-[10px] capitalize">
                  {tag}
                </Badge>
              ))}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {onToggleContactAi && !thread.group && (
              <label className="flex items-center gap-2 rounded-md border border-border/70 px-2 py-1 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={contact?.smsAiEnabled === true || thread.contactAiEnabled === true}
                  disabled={togglingContactAi || contact?.smsOptOut === true || thread.contactOptedOut === true}
                  onChange={(event) => onToggleContactAi(event.target.checked)}
                />
                AI replies enabled
              </label>
            )}
            {callAction}
            <Button variant="ghost" size="sm" onClick={onOpenContact}>
              Details
            </Button>
          </div>
        </div>
      )}

      {thread.aiPausedUntil && new Date(thread.aiPausedUntil) > new Date() && (
        <div className="flex flex-col gap-2 border-b border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-4">
          <div className="flex min-w-0 items-start gap-2 sm:items-center">
            <Pause className="h-3.5 w-3.5" />
            <span>
              {thread.aiRateLimitedAt ? 'AI rate-limited.' : 'AI replies paused.'}
              {' Resumes '}
              {formatDistanceToNow(new Date(thread.aiPausedUntil), { addSuffix: true })}.
            </span>
          </div>
          {onResumeAi && (
            <Button variant="outline" size="sm" onClick={onResumeAi} disabled={resumingAi}>
              {resumingAi ? 'Resuming…' : 'Resume AI'}
            </Button>
          )}
        </div>
      )}

      <div ref={scrollRef} className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-muted/20 px-3 py-4 sm:p-4">
        {grouped.length === 0 ? (
          <div className="flex flex-1 items-center justify-center px-6 text-center text-sm text-muted-foreground">
            No messages yet. Start the conversation below.
          </div>
        ) : (
          <div className="mt-auto space-y-5">
            {grouped.map((group) => (
              <div key={group.date} className="space-y-3">
                <div className="text-center text-xs text-muted-foreground">{group.date}</div>
                {group.items.map(({ message, reactions }) => (
                  <SmsMessageBubble
                    key={message.id}
                    message={message}
                    reactions={reactions}
                    attachments={messageAttachments?.[message.id]}
                    attachmentsLoading={messageAttachmentsLoading}
                  />
                ))}
              </div>
            ))}
          </div>
        )}
      </div>

      <SmsComposer
        value={composerValue}
        onChange={onComposerChange}
        onSend={onSend}
        disabled={sending || sendDisabled || nothingToSend || attachmentsPending}
        senderControl={senderControl}
        attachments={draftAttachments}
        onAttachFiles={onAttachFiles}
        onRemoveAttachment={onRemoveAttachment}
        onRetryAttachment={onRetryAttachment}
        attachDisabled={sending}
        attachUnavailableReason={attachUnavailableReason}
        attachmentNotice={attachmentNotice}
        placeholder={`Write a message to ${name}`}
        templates={templates}
        compact={isMobile}
        onSelectTemplate={(text) => {
          onSelectTemplate?.(text);
        }}
      />
    </div>
  );
};
