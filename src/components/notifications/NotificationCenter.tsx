import { EmptyState } from '@/components/ui/empty-state';
import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { API_BASE_URL } from "@/config/env";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { BellIcon, CheckIcon, CameraIcon, ClockIcon, MessageSquare, CalendarPlus, CalendarCheck, Play, CheckCircle2, XCircle, PauseCircle, Pencil, Eye, DollarSign, Upload, AlertCircle, RefreshCw, Clapperboard, ArrowUpRight } from "lucide-react";
import { InlineSpinner as Loader2 } from '@/components/ui/inline-spinner';
import { motion } from "framer-motion";
import { format, isToday, isYesterday, differenceInMinutes } from 'date-fns';
import { useNotifications, NotificationItem } from '@/hooks/useNotifications';
import { cn } from '@/lib/utils';
import { formatBadgeCount } from '@/utils/formatBadgeCount';
import { useIsMobile } from '@/hooks/use-mobile';
import type { DashboardShootModalNavigationState } from '@/types/dashboard';
import { groupNotifications } from '@/utils/notificationGroups';
import { NotificationGroupCard } from './NotificationGroupCard';
import { NotificationTimelineDialog } from './NotificationTimelineDialog';

// Notification types
type NotificationType = 'all' | 'unread' | 'attention' | NotificationItem['type'];

// Check if notification is within the last 30 minutes
const isRecent = (dateString: string | null | undefined): boolean => {
  if (!dateString) return false;
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return false;
    const now = new Date();
    const diff = differenceInMinutes(now, date);
    return diff >= 0 && diff <= 30;
  } catch {
    return false;
  }
};

export function NotificationCenter() {
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const isMobile = useIsMobile();
  const [isOpen, setIsOpen] = useState(false);
  const { notifications, unreadCount, loading, error, refresh, markAsRead, markManyAsRead, markAllAsRead, readSyncError, retryReadSync, hasMore, loadMore, loadingMore } =
    useNotifications(isOpen);
  const [chosenTab, setActiveTab] = useState<NotificationType | null>(null);
  const [timelineId, setTimelineId] = useState<string | null>(null);
  const groups = useMemo(() => groupNotifications(notifications), [notifications]);
  const studio = groups.filter(group => group.type === 'studio');
  const unreadStudio = studio.filter(group => group.unreadCount > 0).length;
  const activeTab = chosenTab === 'studio' && !studio.length
    ? 'shoots'
    : chosenTab ?? (unreadStudio ? 'studio' : 'shoots');
  const attentionCount = groups.filter(group => group.attention.length > 0).length;
  const visibleGroups = groups.filter(group => activeTab === 'all' || (activeTab === 'unread' ? group.unreadCount > 0 : activeTab === 'attention' ? group.attention.length > 0 : group.type === activeTab))
    .sort((a, b) => Number(b.attention.length > 0) - Number(a.attention.length > 0));
  const [cancellationDialogOpen, setCancellationDialogOpen] = useState(false);
  const [cancellationShootId, setCancellationShootId] = useState<number | null>(null);
  const [cancellationProcessing, setCancellationProcessing] = useState(false);
  const [holdDialogOpen, setHoldDialogOpen] = useState(false);
  const [holdShootId, setHoldShootId] = useState<number | null>(null);
  const [holdProcessing, setHoldProcessing] = useState(false);

  // Handle cancellation approval
  const handleApproveCancellation = async () => {
    if (!cancellationShootId) return;
    setCancellationProcessing(true);
    try {
      const token = localStorage.getItem('authToken') || localStorage.getItem('token');
      const response = await fetch(`${API_BASE_URL}/api/shoots/${cancellationShootId}/approve-cancellation`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      });
      if (response.ok) {
        toast({
          title: "Cancellation approved",
          description: "The shoot has been cancelled successfully.",
        });
        setCancellationDialogOpen(false);
        setCancellationShootId(null);
        refresh();
      } else {
        const data = await response.json();
        toast({
          title: "Error",
          description: data.message || "Failed to approve cancellation",
          variant: "destructive",
        });
      }
    } catch (err) {
      toast({
        title: "Error",
        description: "Failed to approve cancellation",
        variant: "destructive",
      });
    } finally {
      setCancellationProcessing(false);
    }
  };

  const handleApproveHold = async () => {
    if (!holdShootId) return;
    setHoldProcessing(true);
    try {
      const token = localStorage.getItem('authToken') || localStorage.getItem('token');
      const response = await fetch(`${API_BASE_URL}/api/shoots/${holdShootId}/approve-hold`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      });
      if (response.ok) {
        toast({
          title: 'Hold approved',
          description: 'The shoot has been placed on hold.',
        });
        setHoldDialogOpen(false);
        setHoldShootId(null);
        refresh();
      } else {
        const data = await response.json();
        toast({
          title: 'Error',
          description: data.message || 'Failed to approve hold request',
          variant: 'destructive',
        });
      }
    } catch (err) {
      toast({
        title: 'Error',
        description: 'Failed to approve hold request',
        variant: 'destructive',
      });
    } finally {
      setHoldProcessing(false);
    }
  };

  const handleRejectHold = async () => {
    if (!holdShootId) return;
    setHoldProcessing(true);
    try {
      const token = localStorage.getItem('authToken') || localStorage.getItem('token');
      const response = await fetch(`${API_BASE_URL}/api/shoots/${holdShootId}/reject-hold`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify({ reason: 'Hold request rejected' }),
      });
      if (response.ok) {
        toast({
          title: 'Hold request rejected',
          description: 'The hold request has been rejected.',
        });
        setHoldDialogOpen(false);
        setHoldShootId(null);
        refresh();
      } else {
        const data = await response.json();
        toast({
          title: 'Error',
          description: data.message || 'Failed to reject hold request',
          variant: 'destructive',
        });
      }
    } catch (err) {
      toast({
        title: 'Error',
        description: 'Failed to reject hold request',
        variant: 'destructive',
      });
    } finally {
      setHoldProcessing(false);
    }
  };

  // Handle cancellation rejection
  const handleRejectCancellation = async () => {
    if (!cancellationShootId) return;
    setCancellationProcessing(true);
    try {
      const token = localStorage.getItem('authToken') || localStorage.getItem('token');
      const response = await fetch(`${API_BASE_URL}/api/shoots/${cancellationShootId}/reject-cancellation`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify({ reason: 'Admin rejected the cancellation request' }),
      });
      if (response.ok) {
        toast({
          title: "Cancellation rejected",
          description: "The cancellation request has been rejected.",
        });
        setCancellationDialogOpen(false);
        setCancellationShootId(null);
        refresh();
      } else {
        const data = await response.json();
        toast({
          title: "Error",
          description: data.message || "Failed to reject cancellation",
          variant: "destructive",
        });
      }
    } catch (err) {
      toast({
        title: "Error",
        description: "Failed to reject cancellation",
        variant: "destructive",
      });
    } finally {
      setCancellationProcessing(false);
    }
  };

  // Handle notification click - mark as read and navigate or show dialog
  const handleNotificationClick = (notification: NotificationItem) => {
    markAsRead(notification.id);
    if (notification.type === 'studio') {
      setIsOpen(false);
      if (notification.actionUrl) navigate(notification.actionUrl);
      return;
    }
    
    // Check if this is a cancellation request notification
    const notificationAction = notification.action?.toLowerCase() || '';
    const notificationTitle = notification.title.toLowerCase();

    // Shoot assignment review: open the shoot details modal focused on the
    // photographer/schedule assignment section so the reviewer sees the warnings.
    const metadata = notification.metadata ?? {};
    const metadataActionType =
      typeof metadata.action_type === 'string' ? metadata.action_type : undefined;
    const isShootAssignmentReview =
      notification.action === 'shoot_assignment_review' ||
      metadataActionType === 'open_shoot_details_popup';

    if (isShootAssignmentReview) {
      const actionPayload =
        metadata.action_payload && typeof metadata.action_payload === 'object'
          ? (metadata.action_payload as Record<string, unknown>)
          : undefined;
      const payloadShootId =
        actionPayload && typeof actionPayload.shoot_id === 'number'
          ? actionPayload.shoot_id
          : undefined;
      const shootId = notification.shootId ?? payloadShootId;

      if (shootId) {
        setIsOpen(false);
        const dashboardState: DashboardShootModalNavigationState = {
          openShootId: shootId,
          openShootTab: 'overview',
          openShootFocus: 'schedule_assignments',
        };
        const targetPath = location.pathname === '/dashboard' ? location.pathname : '/dashboard';
        navigate(targetPath, { state: dashboardState });
        return;
      }
    }
    const isCancellation = notificationAction === 'cancellation_requested';
    const isHoldRequest =
      notificationAction.includes('hold_requested') ||
      notificationAction.includes('hold-requested') ||
      notificationTitle.includes('hold requested');
    
    if (isCancellation && notification.shootId) {
      // Open cancellation approval dialog
      setCancellationShootId(notification.shootId);
      setCancellationDialogOpen(true);
      setIsOpen(false);
      return;
    }

    if (isHoldRequest && notification.shootId) {
      setHoldShootId(notification.shootId);
      setHoldDialogOpen(true);
      setIsOpen(false);
      return;
    }
    
    setIsOpen(false);
    if (notification.shootId) {
      const dashboardState: DashboardShootModalNavigationState = {
        openShootId: notification.shootId,
        openShootTab: 'overview',
      };
      const targetPath = location.pathname === '/dashboard' ? location.pathname : '/dashboard';
      navigate(targetPath, { state: dashboardState });
      return;
    }

    if (notification.actionUrl) {
      navigate(notification.actionUrl);
    }
  };

  useEffect(() => {
    if (isOpen) {
      refresh();
    }
  }, [isOpen, refresh]);

  // Format notification date
  const formatNotificationDate = (dateString: string) => {
    const date = new Date(dateString);
    const minutesAgo = differenceInMinutes(new Date(), date);
    
    if (minutesAgo < 1) {
      return 'Just now';
    } else if (minutesAgo < 60) {
      return `${minutesAgo}m ago`;
    } else if (isToday(date)) {
      return `Today, ${format(date, 'h:mm a')}`;
    } else if (isYesterday(date)) {
      return `Yesterday, ${format(date, 'h:mm a')}`;
    } else {
      return format(date, 'MMM d, h:mm a');
    }
  };

  // Get icon + background color based on notification title/type
  const getNotificationIcon = (notification: NotificationItem, _isRecentNotification: boolean): { icon: React.ReactNode; bg: string } => {
    const iconClass = "h-3.5 w-3.5";
    const title = notification.title.toLowerCase();
    const type = notification.type;

    // Messages
    if (type === 'messages' || title.includes('sms') || title.includes('message') || title.includes('email')) {
      return { icon: <MessageSquare className={cn(iconClass, "text-purple-600 dark:text-purple-400")} />, bg: "bg-purple-100 dark:bg-purple-900/40" };
    }

    // Payment / Invoice
    if (title.includes('payment') || title.includes('paid') || title.includes('invoice')) {
      return { icon: <DollarSign className={cn(iconClass, "text-emerald-600 dark:text-emerald-400")} />, bg: "bg-emerald-100 dark:bg-emerald-900/40" };
    }

    // Cancellation
    if (title.includes('cancel')) {
      return { icon: <XCircle className={cn(iconClass, "text-red-600 dark:text-red-400")} />, bg: "bg-red-100 dark:bg-red-900/40" };
    }

    // Declined
    if (title.includes('decline')) {
      return { icon: <XCircle className={cn(iconClass, "text-red-600 dark:text-red-400")} />, bg: "bg-red-100 dark:bg-red-900/40" };
    }

    // Hold
    if (title.includes('hold')) {
      return { icon: <PauseCircle className={cn(iconClass, "text-amber-600 dark:text-amber-400")} />, bg: "bg-amber-100 dark:bg-amber-900/40" };
    }

    // Request
    if (title.includes('request')) {
      return { icon: <CalendarPlus className={cn(iconClass, "text-amber-600 dark:text-amber-400")} />, bg: "bg-amber-100 dark:bg-amber-900/40" };
    }

    // Created
    if (title.includes('created')) {
      return { icon: <CalendarPlus className={cn(iconClass, "text-green-600 dark:text-green-400")} />, bg: "bg-green-100 dark:bg-green-900/40" };
    }

    // Approved
    if (title.includes('approved')) {
      return { icon: <CalendarCheck className={cn(iconClass, "text-green-600 dark:text-green-400")} />, bg: "bg-green-100 dark:bg-green-900/40" };
    }

    // Scheduled / Rescheduled
    if (title.includes('scheduled') || title.includes('rescheduled')) {
      return { icon: <CalendarCheck className={cn(iconClass, "text-blue-600 dark:text-blue-400")} />, bg: "bg-blue-100 dark:bg-blue-900/40" };
    }

    // Started
    if (title.includes('started')) {
      return { icon: <Play className={cn(iconClass, "text-sky-600 dark:text-sky-400")} />, bg: "bg-sky-100 dark:bg-sky-900/40" };
    }

    // Completed / Delivered
    if (title.includes('completed') || title.includes('complete') || title.includes('delivered')) {
      return { icon: <CheckCircle2 className={cn(iconClass, "text-emerald-600 dark:text-emerald-400")} />, bg: "bg-emerald-100 dark:bg-emerald-900/40" };
    }

    // Editing
    if (title.includes('editing')) {
      return { icon: <Pencil className={cn(iconClass, "text-violet-600 dark:text-violet-400")} />, bg: "bg-violet-100 dark:bg-violet-900/40" };
    }

    // Review
    if (title.includes('review')) {
      return { icon: <Eye className={cn(iconClass, "text-indigo-600 dark:text-indigo-400")} />, bg: "bg-indigo-100 dark:bg-indigo-900/40" };
    }

    // Upload / Media
    if (title.includes('upload') || title.includes('media')) {
      return { icon: <Upload className={cn(iconClass, "text-cyan-600 dark:text-cyan-400")} />, bg: "bg-cyan-100 dark:bg-cyan-900/40" };
    }

    // Assigned
    if (title.includes('assigned')) {
      return { icon: <CalendarCheck className={cn(iconClass, "text-blue-600 dark:text-blue-400")} />, bg: "bg-blue-100 dark:bg-blue-900/40" };
    }

    // Update
    if (title.includes('update')) {
      return { icon: <RefreshCw className={cn(iconClass, "text-blue-600 dark:text-blue-400")} />, bg: "bg-blue-100 dark:bg-blue-900/40" };
    }

    // Error / Alert
    if (title.includes('issue') || title.includes('error') || title.includes('alert')) {
      return { icon: <AlertCircle className={cn(iconClass, "text-red-600 dark:text-red-400")} />, bg: "bg-red-100 dark:bg-red-900/40" };
    }

    // Fallback based on type
    switch (type) {
      case 'shoots':
        return { icon: <CameraIcon className={cn(iconClass, "text-blue-600 dark:text-blue-400")} />, bg: "bg-blue-100 dark:bg-blue-900/40" };
      case 'system':
        return { icon: <ClockIcon className={cn(iconClass, "text-orange-600 dark:text-orange-400")} />, bg: "bg-orange-100 dark:bg-orange-900/40" };
      default:
        return { icon: <BellIcon className={cn(iconClass, "text-primary")} />, bg: "bg-primary/10" };
    }
  };

  const renderNotification = (notification: NotificationItem, isRecentNotification: boolean) => {
    const isUnread = !notification.isRead;
    if (notification.type === 'studio') {
      const failed = notification.action === 'studio_video_failed';
      return (
        <article key={notification.id} className={cn(
          'flex min-w-0 items-start gap-2 rounded-lg border p-3',
          isUnread ? 'border-primary/30 bg-primary/5' : 'bg-muted/20'
        )}>
          <button
            type="button"
            className="flex min-w-0 flex-1 gap-2.5 rounded text-left focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={notification.actionUrl
              ? `Open Studio takes. ${notification.title}. ${notification.message}`
              : undefined}
            onClick={() => handleNotificationClick(notification)}
            disabled={!notification.actionUrl}
          >
            <span className={cn(
              'grid h-8 w-8 shrink-0 place-items-center rounded-full',
              failed ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300' : 'bg-violet-500/10 text-violet-700 dark:text-violet-300'
            )}>
              {failed ? <AlertCircle aria-hidden className="h-4 w-4" /> : <Clapperboard aria-hidden className="h-4 w-4" />}
            </span>
            <span className="min-w-0 flex-1 space-y-1">
              <span className="flex flex-wrap items-center justify-between gap-x-2">
                <span className={cn('text-sm', isUnread ? 'font-semibold' : 'font-medium')}>{notification.title}</span>
                <span className="text-[10px] text-muted-foreground">{formatNotificationDate(notification.date)}</span>
              </span>
              <span className="block break-words text-xs text-muted-foreground">{notification.message}</span>
              {notification.actionUrl ? (
                <span className="flex items-center gap-1 text-xs font-medium text-primary">
                  Open Studio takes <ArrowUpRight aria-hidden className="h-3.5 w-3.5" />
                </span>
              ) : (
                <span className="block text-xs text-muted-foreground">This link is unavailable.</span>
              )}
            </span>
          </button>
          {isUnread && (
            <Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label="Mark as read"
              onClick={() => { setActiveTab(activeTab); markAsRead(notification.id); }}>
              <CheckIcon aria-hidden className="h-4 w-4" />
            </Button>
          )}
        </article>
      );
    }
    
    // Clean styling: New (prominent blue) > Unread (blue left bar) > Read (muted)
    const getContainerStyles = () => {
      if (isRecentNotification) {
        // New notifications (last 30 min) - very prominent blue styling
        return cn(
          'border-2 border-blue-500',
          'bg-gradient-to-r from-blue-100 to-blue-50 dark:from-blue-900/50 dark:to-blue-950/30',
          'hover:from-blue-150 hover:to-blue-100 dark:hover:from-blue-900/60 dark:hover:to-blue-950/40',
          'shadow-md shadow-blue-200 dark:shadow-blue-900/30'
        );
      }
      if (isUnread) {
        // Unread but older - white background with blue left bar
        return cn(
          'border border-slate-200 dark:border-border',
          'bg-white dark:bg-card',
          'hover:bg-slate-50 dark:hover:bg-muted/30'
        );
      }
      // Read - greyed out appearance
      return cn(
        'border border-gray-200 dark:border-border/40',
        'bg-gray-100 dark:bg-muted/30',
        'opacity-50 hover:opacity-70'
      );
    };
    
    // Indicator bar for unread (not new) notifications - color based on action type
    const showUnreadBar = isUnread && !isRecentNotification;
    
    // Get indicator bar color based on notification type
    const getIndicatorColor = () => {
      const title = notification.title.toLowerCase();
      const action = (notification.action || '').toLowerCase();
      
      // Cancellation - red
      if (title.includes('cancel') || action.includes('cancel')) {
        return 'bg-red-500';
      }
      // Declined - red
      if (title.includes('decline') || action.includes('decline')) {
        return 'bg-red-500';
      }
      // New request - green
      if (title.includes('request') || action.includes('request') || title.includes('new shoot')) {
        return 'bg-green-500';
      }
      // Approved - green
      if (title.includes('approved') || action.includes('approved')) {
        return 'bg-green-500';
      }
      // Completed/Delivered - green
      if (title.includes('completed') || title.includes('delivered') || action.includes('completed')) {
        return 'bg-green-500';
      }
      // Payment - green
      if (title.includes('payment') || title.includes('paid') || action.includes('payment')) {
        return 'bg-green-500';
      }
      // On hold - amber/orange
      if (title.includes('hold') || action.includes('hold')) {
        return 'bg-amber-500';
      }
      // Default - blue
      return 'bg-blue-500';
    };

    return (
      <motion.div
        key={notification.id}
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, height: 0 }}
        transition={{ duration: 0.2 }}
        className={cn(
          'px-3 py-2 rounded-lg cursor-pointer transition-all relative overflow-hidden',
          getContainerStyles()
        )}
        onClick={() => handleNotificationClick(notification)}
      >
        {/* Color-coded indicator bar for unread notifications */}
        {showUnreadBar && (
          <div className={cn("absolute left-0 top-0 bottom-0 w-1 rounded-l-xl", getIndicatorColor())} />
        )}
        
        <div className="flex items-center gap-2.5">
          {(() => {
            const { icon, bg } = getNotificationIcon(notification, isRecentNotification);
            return (
              <div className={cn("flex-shrink-0 flex items-center justify-center h-7 w-7 rounded-full", bg)}>
                {icon}
              </div>
            );
          })()}
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <h4 className={cn(
                  "text-xs truncate",
                  isUnread ? "font-semibold text-foreground" : "font-normal text-muted-foreground"
                )}>
                  {notification.title}
                </h4>
                {isRecentNotification && (
                  <Badge 
                    className="bg-blue-500 text-white border-0 text-[9px] px-1 py-0 font-medium leading-tight"
                  >
                    New
                  </Badge>
                )}
              </div>
              <span className={cn(
                "text-[10px] whitespace-nowrap flex-shrink-0",
                isUnread ? "text-muted-foreground font-medium" : "text-muted-foreground/70"
              )}>
                {formatNotificationDate(notification.date)}
              </span>
            </div>
            <p className={cn(
              "text-[11px] line-clamp-1",
              isUnread ? "text-muted-foreground" : "text-muted-foreground/60"
            )}>
              {notification.message}
            </p>
          </div>
          {isUnread && (
            <Button 
              variant="ghost" 
              size="icon" 
              className="h-5 w-5 flex-shrink-0 rounded-full hover:bg-blue-100 dark:hover:bg-blue-900/30 text-blue-600 dark:text-blue-400"
              onClick={(e) => {
                e.stopPropagation();
                markAsRead(notification.id);
              }}
              title="Mark as read"
            >
              <CheckIcon className="h-3 w-3" />
            </Button>
          )}
        </div>
      </motion.div>
    );
  };

  const unreadBadgeLabel = formatBadgeCount(unreadCount);

  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <SheetTrigger asChild>
        <Button 
          variant="ghost" 
          size="icon" 
          className="relative"
          aria-label={unreadCount ? `Notifications, ${unreadCount} unread groups` : 'Notifications'}
          onClick={() => setIsOpen(true)}
        >
          <BellIcon className="h-5 w-5" />
          {unreadBadgeLabel && (
            <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
              {unreadBadgeLabel}
            </span>
          )}
        </Button>
      </SheetTrigger>
      
      <SheetContent
        side={isMobile ? "top" : "right"}
        className={cn(
          "p-0 flex flex-col",
          isMobile
            ? "w-full max-h-[95vh] rounded-b-2xl [&>button]:hidden"
            : "w-[380px] sm:w-[540px] sm:max-w-[540px]"
        )}
      >
        <SheetHeader className={cn('px-6 py-4 border-b', !isMobile && 'pr-12')}>
          <div className="flex justify-between items-center">
            <SheetTitle>Notifications</SheetTitle>
            {unreadCount > 0 && (
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={() => { setActiveTab(activeTab); markAllAsRead(); }}
                className="text-xs"
              >
                <CheckIcon className="h-3.5 w-3.5 mr-1.5" />
                Mark all as read
              </Button>
            )}
          </div>
        </SheetHeader>
        
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="px-4 pt-3 pb-2 border-b">
            <div className="flex items-center gap-1 overflow-x-auto scrollbar-hide" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
              {[
                ...(studio.length ? [{ value: 'studio', label: 'Studio', count: unreadStudio }] : []),
                { value: 'shoots', label: 'Shoots', count: null },
                { value: 'attention', label: 'Needs attention', count: attentionCount },
                { value: 'unread', label: 'Unread', count: unreadCount },
                { value: 'messages', label: 'Messages', count: null },
                { value: 'system', label: 'System', count: null },
                { value: 'all', label: 'All', count: groups.length },
              ].map((tab) => (
                <button
                  key={tab.value}
                  aria-pressed={activeTab === tab.value}
                  aria-label={tab.count ? `${tab.label} (${tab.count})` : tab.label}
                  onClick={() => setActiveTab(tab.value as NotificationType)}
                  className={cn(
                    'px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors',
                    studio.length > 0 && 'sm:px-1.5',
                    activeTab === tab.value
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  )}
                >
                  {tab.label}
                  {tab.count !== null && tab.count > 0 && (
                    <span className="ml-1.5 text-[10px]">({tab.count})</span>
                  )}
                </button>
              ))}
            </div>
          </div>
          
          <SheetDescription className="px-4 pt-2 text-[11px] text-muted-foreground">
            Unread counts show groups with new updates.
          </SheetDescription>
          {readSyncError && <div role="status" className="px-4 pt-2 text-xs text-amber-700 dark:text-amber-400">{readSyncError} <Button type="button" variant="link" className="h-auto px-1 text-xs" onClick={() => void retryReadSync()}>Retry sync</Button></div>}
          <div className="flex-1 overflow-hidden">
            <ScrollArea className={cn(isMobile ? "h-[calc(95vh-210px)]" : "h-[calc(100vh-180px)]", "p-4")} style={{ background: 'transparent' }}>
              {loading ? (
                <div className="flex items-center justify-center h-40 text-muted-foreground gap-2">
                  <Loader2 className="h-4 w-4" />
                  <span>Loading notifications…</span>
                </div>
              ) : error ? (
                <div role="alert" className="py-8 text-center text-sm text-destructive"><p>Could not load notifications.</p><Button variant="outline" className="mt-3" onClick={() => void refresh()}>Try Again</Button></div>
              ) : visibleGroups.length > 0 ? (
                <div className="space-y-2">
                  {visibleGroups.map(group => group.shootId || group.events.length > 1 ? <NotificationGroupCard
                    key={group.id} group={group} formatDate={formatNotificationDate}
                    onTimeline={() => setTimelineId(group.id)}
                    onOpen={() => handleNotificationClick({ ...group.latest, action: undefined, title: group.title })}
                    onRead={() => markManyAsRead(group.events.map(event => event.id))}
                  /> : renderNotification(group.latest, isRecent(group.latest.date)))}
                </div>
              ) : (
                <EmptyState icon="notifications" title="No notifications" description="You’re all caught up. New updates will appear here." className="min-h-60" />
              )}
              {!loading && !error && hasMore && (
                <Button type="button" variant="outline" className="mt-3 w-full" disabled={loadingMore} onClick={() => void loadMore()}>
                  {loadingMore ? 'Loading…' : 'Load more notifications'}
                </Button>
              )}
            </ScrollArea>
          </div>
        </div>

        {/* Close button at bottom - mobile only */}
        {isMobile && (
          <div className="px-4 py-3 border-t">
            <Button
              variant="outline"
              className="w-full rounded-xl"
              onClick={() => setIsOpen(false)}
            >
              Close
            </Button>
          </div>
        )}
      </SheetContent>

      <NotificationTimelineDialog
        group={groups.find(group => group.id === timelineId)}
        onClose={() => setTimelineId(null)} onRead={markManyAsRead}
        onOpen={handleNotificationClick} formatDate={formatNotificationDate}
      />
      {/* Cancellation Approval Dialog */}
      <Dialog open={cancellationDialogOpen} onOpenChange={setCancellationDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <XCircle className="h-5 w-5" />
              Cancellation Request
            </DialogTitle>
            <DialogDescription>
              A client has requested to cancel shoot #{cancellationShootId}. Would you like to approve or reject this cancellation?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => {
                setCancellationDialogOpen(false);
                setCancellationShootId(null);
              }}
              disabled={cancellationProcessing}
            >
              Close
            </Button>
            <Button
              variant="outline"
              onClick={handleRejectCancellation}
              disabled={cancellationProcessing}
            >
              {cancellationProcessing ? (
                <Loader2 aria-hidden="true" className="h-4 w-4 mr-2" />
              ) : null}
              Reject
            </Button>
            <Button
              variant="destructive"
              onClick={handleApproveCancellation}
              disabled={cancellationProcessing}
            >
              {cancellationProcessing ? (
                <Loader2 aria-hidden="true" className="h-4 w-4 mr-2" />
              ) : null}
              Approve Cancellation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Hold Approval Dialog */}
      <Dialog open={holdDialogOpen} onOpenChange={setHoldDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-600">
              <PauseCircle className="h-5 w-5" />
              Hold Request
            </DialogTitle>
            <DialogDescription>
              A client has requested to put shoot #{holdShootId} on hold. Would you like to approve or reject this request?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => {
                setHoldDialogOpen(false);
                setHoldShootId(null);
              }}
              disabled={holdProcessing}
            >
              Close
            </Button>
            <Button variant="outline" onClick={handleRejectHold} disabled={holdProcessing}>
              {holdProcessing ? <Loader2 aria-hidden="true" className="h-4 w-4 mr-2" /> : null}
              Reject
            </Button>
            <Button
              className="bg-amber-600 hover:bg-amber-700 text-white"
              onClick={handleApproveHold}
              disabled={holdProcessing}
            >
              {holdProcessing ? <Loader2 aria-hidden="true" className="h-4 w-4 mr-2" /> : null}
              Approve Hold
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Sheet>
  );
}
