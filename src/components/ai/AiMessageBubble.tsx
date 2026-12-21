import React, { useState } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useAuth } from '@/components/auth/AuthProvider';
import { ReproAiIcon } from '@/components/icons/ReproAiIcon';
import { getAvatarUrl } from '@/utils/defaultAvatars';
import { Check, Copy, ExternalLink } from 'lucide-react';
import type { AiActionPayload, AiMessage } from '@/types/ai';
import { apiClient } from '@/services/api';
import { executeShootOperatorAction } from '@/services/aiService';
import { toast } from '@/components/ui/use-toast';
import { openCheckoutLink } from '@/utils/checkoutLaunch';
import { Link } from 'react-router-dom';
import { supportArticleUrl } from '@/services/supportKnowledge';
import { ChatText } from './ChatText';
import type { useRobbieActionFeedback } from './useRobbieActionFeedback';

interface AiMessageBubbleProps {
  message: AiMessage;
  className?: string;
  actionFeedback?: ReturnType<typeof useRobbieActionFeedback>;
}

export function AiMessageBubble({ message, className, actionFeedback }: AiMessageBubbleProps) {
  const isUser = message.sender === 'user';
  const isAssistant = message.sender === 'assistant';
  const feedback = actionFeedback?.feedback;
  const actionState = feedback?.messageId === message.id ? feedback.state : 'ready';
  const metadata = message.metadata || {};
  const toolStatus = metadata.tool_status as string | undefined;
  const actions = Array.isArray(metadata.actions) ? (metadata.actions as AiActionPayload[]) : [];
  const knowledgeArticles = Array.isArray(metadata.knowledge_articles)
    ? metadata.knowledge_articles.filter((item: unknown): item is { id: string; title: string } => Boolean(item && typeof item === 'object' && 'id' in item && typeof item.id === 'string' && 'title' in item && typeof item.title === 'string'))
    : [];
  const showToolStatus = isAssistant && Boolean(toolStatus);
  const toolStatusOk = showToolStatus ? toolStatus === 'success' : false;
  const [actionLoading, setActionLoading] = useState<Record<string, boolean>>({});
  const { user } = useAuth();
  const userName = user?.name || user?.email?.split('@')[0] || 'You';
  const userAvatarUrl = user
    ? getAvatarUrl(user.avatar, user.role, user.gender, user.id)
    : undefined;
  const userInitials = userName
    .split(' ')
    .map((part) => part[0])
    .join('')
    .toUpperCase()
    .substring(0, 2);

  const handleCopy = () => {
    navigator.clipboard.writeText(message.content);
    // Could add toast notification here
  };

  const handleApply = () => {
    // Handle apply action based on metadata
    if (metadata.action === 'apply_listing_changes') {
      // Trigger listing update
      console.log('Applying listing changes', metadata);
    }
  };

  const setLoadingFor = (key: string, value: boolean) => {
    setActionLoading((prev) => ({ ...prev, [key]: value }));
  };

  const handleAction = async (action: AiActionPayload, actionKey: string) => {
    setLoadingFor(actionKey, true);
    const finish = actionFeedback?.beginAction?.(message.id);
    let reaction: 'done' | 'worried' | undefined;

    try {
      switch (action.type) {
        case 'open_shoot':
          if (action.shootId) {
            window.dispatchEvent(
              new CustomEvent('ai-open-shoot', {
                detail: { shootId: action.shootId },
              }),
            );
          }
          break;
        case 'open_shoot_tab':
          if (action.shootId) {
            window.dispatchEvent(
              new CustomEvent('ai-open-shoot', {
                detail: { shootId: action.shootId, tab: action.tab || 'overview' },
              }),
            );
          }
          break;
        case 'start_robbie_upload':
          window.dispatchEvent(
            new CustomEvent('robbie-start-upload', {
              detail: action,
            }),
          );
          break;
        case 'finalize_raw_upload':
        case 'sync_iguide':
        case 'sync_cubicasa':
        case 'save_cubicasa_identifiers':
        case 'apply_shoot_update': {
          const result = await executeShootOperatorAction(action);
          const queued = result?.queued === true || Number(result?.queued_assets) > 0 ||
            ['pending', 'queued', 'processing', 'running'].includes(String(result?.status));
          // RAW finalization also returns 200 when the shoot was already submitted.
          const confirmed = action.type === 'finalize_raw_upload'
            ? result?.workflow_status_changed === true
            : result?.success === true;
          if (result?.success === false) reaction = 'worried';
          else if (confirmed && !queued) reaction = 'done';
          toast({
            title: reaction === 'worried' ? 'Robbie action needs attention' : reaction === 'done' ? 'Robbie action complete' : 'Robbie action update',
            description: result?.message || action.label || 'Check the shoot for the latest status.',
            variant: result?.success === false ? 'destructive' : 'default',
          });
          if (action.shootId) {
            window.dispatchEvent(
              new CustomEvent('robbie-operator-action-complete', {
                detail: { action, result },
              }),
            );
          }
          break;
        }
        case 'approve_cancellation':
          if (action.shootId) {
            const response = await apiClient.post(`/shoots/${action.shootId}/approve-cancellation`);
            if (response.status === 200 && response.data?.data) reaction = 'done';
            toast({ title: 'Cancellation approved', description: `Shoot #${action.shootId} cancelled.` });
          }
          break;
        case 'reject_cancellation':
          if (action.shootId) {
            const response = await apiClient.post(`/shoots/${action.shootId}/reject-cancellation`);
            if (response.status === 200 && response.data?.data) reaction = 'done';
            toast({ title: 'Cancellation rejected', description: `Shoot #${action.shootId} kept active.` });
          }
          break;
        case 'create_checkout_link':
          if (action.shootId) {
            const response = await apiClient.post(`/shoots/${action.shootId}/create-checkout-link`);
            const checkoutUrl = response.data?.checkoutUrl;
            if (checkoutUrl) {
              openCheckoutLink(checkoutUrl);
            } else {
              throw new Error('No checkout URL returned');
            }
          }
          break;
        case 'pay_multiple_shoots':
          if (Array.isArray(action.shootIds) && action.shootIds.length > 0) {
            const response = await apiClient.post('/payments/multiple-shoots', {
              shoot_ids: action.shootIds,
            });
            const checkoutUrl = response.data?.checkoutUrl;
            if (checkoutUrl) {
              openCheckoutLink(checkoutUrl);
            } else {
              throw new Error('No checkout URL returned');
            }
          }
          break;
        case 'ready_for_review':
          if (action.shootId) {
            const response = await apiClient.post(`/shoots/${action.shootId}/ready-for-review`);
            if (response.status === 200 && response.data?.data) reaction = 'done';
            toast({ title: 'Marked ready', description: `Shoot #${action.shootId} is ready for review.` });
          }
          break;
        case 'assign_editor':
          if (action.shootId) {
            const response = await apiClient.post(`/shoots/${action.shootId}/assign-editor`, {
              editor_id: action.editorId ?? null,
            });
            if (response.status === 200 && response.data?.data) reaction = 'done';
            toast({ title: 'Editor assigned', description: `Shoot #${action.shootId} assigned to an editor.` });
          }
          break;
        default:
          console.warn('Unknown action type:', action.type);
      }
    } catch (error: unknown) {
      reaction = 'worried';
      const failure = error as { response?: { data?: { message?: string } }; message?: string };
      toast({
        title: 'Action failed',
        description: failure?.response?.data?.message || failure?.message || 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setLoadingFor(actionKey, false);
      finish?.(reaction);
    }
  };

  return (
    <div className={cn("flex w-full", isUser ? 'justify-end' : 'justify-start', className)}>
      <div
        className={cn(
          "flex items-end gap-2 md:gap-3",
          isUser ? "flex-row-reverse max-w-[85%]" : "flex-row max-w-[90%]"
        )}
      >
        {isAssistant && (
          <div className="flex-shrink-0">
            <ReproAiIcon
              state={actionState}
              motion={actionState === 'ready' ? 'off' : actionState === 'working' ? 'loop' : 'once'}
              size={28}
              className="w-7 h-7 md:w-9 md:h-9"
            />
          </div>
        )}
        {isUser && (
          <Avatar className="h-9 w-9">
            <AvatarImage src={userAvatarUrl} alt={userName} />
            <AvatarFallback className="text-[10px] font-semibold">
              {userInitials}
            </AvatarFallback>
          </Avatar>
        )}
        <div className={cn("flex flex-col gap-2", isUser ? "items-end" : "items-start")}>
          {/* Main message bubble */}
          <div
            className={cn(
              "w-fit max-w-[86vw] md:max-w-[620px] rounded-[34px] px-4 py-2.5 shadow-sm",
              isUser ? 'rounded-br-[12px]' : 'rounded-bl-[12px]',
              isUser
                ? 'bg-blue-500 text-white'
                : 'bg-blue-50 text-slate-900 border border-blue-100/80 dark:bg-slate-800/80 dark:text-slate-100 dark:border-slate-700/40'
            )}
          >
            <p className="text-sm whitespace-pre-wrap break-words [overflow-wrap:anywhere] max-w-full leading-relaxed">
              <ChatText content={message.content} />
            </p>
          </div>

        {isAssistant && knowledgeArticles.length > 0 && <nav aria-label="Guides used in this answer" className="max-w-full space-y-2 px-1"><p className="text-xs font-medium text-muted-foreground">Related guides</p><div className="flex flex-wrap gap-2">{knowledgeArticles.map((article: { id: string; title: string }) => <Link key={article.id} to={supportArticleUrl(article.id)} className="inline-flex min-h-11 items-center rounded-lg border bg-background px-3 py-2 text-xs font-medium text-primary hover:bg-accent">{article.title}</Link>)}</div></nav>}

        {/* Action buttons for assistant messages with specific actions */}
        {isAssistant && (metadata.action || actions.length > 0) && (
          <div className="flex items-center gap-2 mt-2">
            {actions.map((action: AiActionPayload, index: number) => {
              const actionKey = `${action.type}-${action.shootId ?? action.id ?? index}`;
              return (
                <Button
                  key={actionKey}
                  size="sm"
                  variant="outline"
                  onClick={() => handleAction(action, actionKey)}
                  disabled={actionLoading[actionKey]}
                  className="h-8 text-xs"
                >
                  {actionLoading[actionKey] ? 'Working...' : (action.label ?? action.type)}
                </Button>
              );
            })}
            {metadata.action === 'apply_listing_changes' && (
              <Button
                size="sm"
                variant="outline"
                onClick={handleApply}
                className="h-8 text-xs"
              >
                <Check className="h-3 w-3 mr-1" />
                Apply to Listing
              </Button>
            )}
            {metadata.shoot_id && (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  window.dispatchEvent(
                    new CustomEvent('ai-open-shoot', {
                      detail: { shootId: metadata.shoot_id, tab: metadata.tab || 'overview' },
                    }),
                  )
                }
                className="h-8 text-xs"
              >
                <ExternalLink className="h-3 w-3 mr-1" />
                View Shoot
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              onClick={handleCopy}
              className="h-8 text-xs"
            >
              <Copy className="h-3 w-3 mr-1" />
              Copy
            </Button>
          </div>
        )}

        {/* Timestamp */}
          <div
            className={cn(
              "inline-flex items-center gap-1 text-xs text-muted-foreground px-1",
              isUser ? 'text-right' : 'text-left'
            )}
          >
            {showToolStatus && (
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  toolStatusOk ? 'bg-green-500' : 'bg-red-500'
                )}
              />
            )}
            <span>
              {new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}






