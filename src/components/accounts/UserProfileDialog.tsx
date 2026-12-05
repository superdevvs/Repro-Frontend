import { useEffect, useState } from "react";
import { AlertCircle, Bell, Camera, KeyRound, LogIn, Pencil, RefreshCw } from "lucide-react";
import { InlineSpinner as Loader2 } from '@/components/ui/inline-spinner';
import { User } from "@/components/auth/AuthProvider";
import { readOfficePhone, readShowOfficePhoneOnTour } from "@/utils/officePhone";
import { useAuth } from "@/components/auth";
import { Button } from "@/components/ui/button";
import { getAvatarUrl } from "@/utils/defaultAvatars";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Avatar,
  AvatarFallback,
  AvatarImage
} from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import type { RepDetails } from "@/types/auth";
import { EmailHealthBadge } from "@/components/accounts/EmailHealthBadge";
import { BrokerageLogoCard } from "@/components/profile/BrokerageLogoCard";
import { canResendUserVerification } from "@/utils/emailHealth";
import { photographerAddressVisibility } from "@/utils/photographerAddressVisibility";
import type { ResendVerificationResult } from "@/hooks/useResendVerificationEmail";
import { apiClient } from "@/services/api";
import { formatUserRoleLabel } from "@/utils/userRoleLabels";
import { AccountProfileShootsPanel, AccountProfileShootStats } from "@/components/accounts/AccountProfileShootsPanel";
import { useAccountProfileShoots } from "@/hooks/useAccountProfileShoots";
import { cn } from "@/lib/utils";
import styles from "./UserProfileDialog.module.css";

interface UserActivity {
  id: string;
  type: string;
  title: string;
  description: string | null;
  timestamp: string;
  source?: string;
}

type UserProfileDialogUser = User & {
  secondaryRoles?: string[];
  secondary_roles?: string[];
  created_by_name?: string;
  createdBy?: string;
};

interface UserProfileDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: User | null;
  onEdit?: () => void;
  onImpersonate?: () => Promise<void>;
  onBookShoot?: (event: React.MouseEvent<HTMLButtonElement>) => void;
  onManageNotifications?: () => void;
  onResetPassword?: () => void;
  canOpenShoot?: boolean;
  onResendVerification?: (user: UserProfileDialogUser) => Promise<unknown> | void;
  onReviewAddressChange?: (user: UserProfileDialogUser, decision: 'approve' | 'reject') => Promise<void> | void;
  isResendingVerification?: boolean;
  resendFeedback?: ResendVerificationResult | null;
  isReviewingAddress?: boolean;
  accountRep?: string;
}

export function UserProfileDialog({
  open,
  onOpenChange,
  user,
  onEdit,
  onImpersonate,
  onBookShoot,
  onManageNotifications,
  onResetPassword,
  canOpenShoot = false,
  onResendVerification,
  onReviewAddressChange,
  isResendingVerification = false,
  resendFeedback = null,
  isReviewingAddress = false,
  accountRep = 'Unassigned',
}: UserProfileDialogProps) {
  const { role: viewerRole } = useAuth();
  const shootsQuery = useAccountProfileShoots(user, open);
  const [isStartingImpersonation, setIsStartingImpersonation] = useState(false);
  const [activities, setActivities] = useState<UserActivity[]>([]);
  const [isLoadingActivity, setIsLoadingActivity] = useState(false);
  const [activityError, setActivityError] = useState<string | null>(null);
  const [activityReloadKey, setActivityReloadKey] = useState(0);
  const [detailCapsUser, setDetailCapsUser] = useState<{
    role_label?: string | null;
    roleLabel?: string | null;
    editor_type?: string | null;
    editorType?: string | null;
    metadata?: { editing_capabilities?: unknown; editingCapabilities?: unknown } | null;
    editing_capabilities?: unknown;
    editingCapabilities?: unknown;
  } | null>(null);

  useEffect(() => {
    if (!open || !user?.id) {
      setActivities([]);
      setActivityError(null);
      setDetailCapsUser(null);
      return;
    }

    const controller = new AbortController();
    setIsLoadingActivity(true);
    setActivityError(null);

    void apiClient
      .get<{ user: {
        activityLog?: UserActivity[];
        role_label?: string | null;
        roleLabel?: string | null;
        editor_type?: string | null;
        editorType?: string | null;
        metadata?: { editing_capabilities?: unknown; editingCapabilities?: unknown } | null;
        editing_capabilities?: unknown;
        editingCapabilities?: unknown;
      } }>(`/admin/users/${encodeURIComponent(String(user.id))}`, {
        params: { activity_limit: 100 },
        signal: controller.signal,
      })
      .then((response) => {
        if (!controller.signal.aborted) {
          const detail = response.data.user;
          setActivities(Array.isArray(detail?.activityLog) ? detail.activityLog : []);
          setDetailCapsUser(detail ? {
            role_label: detail.role_label,
            roleLabel: detail.roleLabel,
            editor_type: detail.editor_type,
            editorType: detail.editorType,
            metadata: detail.metadata,
            editing_capabilities: detail.editing_capabilities,
            editingCapabilities: detail.editingCapabilities,
          } : null);
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setActivityError(error instanceof Error ? error.message : 'Could not load account activity.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoadingActivity(false);
      });

    return () => controller.abort();
  }, [activityReloadKey, open, user?.id]);

  if (!user) return null;
  const profileUser = user as UserProfileDialogUser;
  const roleLabelUser = {
    ...user,
    ...(detailCapsUser ?? {}),
    metadata: {
      ...(user.metadata ?? {}),
      ...(detailCapsUser?.metadata ?? {}),
    },
  };
  const canSeeSensitiveRepData = viewerRole === 'superadmin';
  const canSeeActivityLog = ['admin', 'superadmin', 'editing_manager', 'salesRep'].includes(viewerRole);
  const canResendVerification = canResendUserVerification(viewerRole, user);
  const addressVisibility = photographerAddressVisibility(user, viewerRole);
  const repDetails = (user.metadata?.repDetails as RepDetails | undefined) || undefined;

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(part => part[0])
      .join('')
      .toUpperCase()
      .substring(0, 2);
  };

  const secondaryRoles = Array.isArray(profileUser.secondaryRoles)
    ? profileUser.secondaryRoles
    : Array.isArray(profileUser.secondary_roles)
      ? profileUser.secondary_roles
      : [];
  const secondaryRoleList = secondaryRoles
    .filter((role: string) => role && role !== user.role)
    .filter((role: string, index: number, list: string[]) => list.indexOf(role) === index);

  const startImpersonation = async () => {
    if (!onImpersonate || isStartingImpersonation) return;
    setIsStartingImpersonation(true);
    try {
      await onImpersonate();
    } finally {
      setIsStartingImpersonation(false);
    }
  };

  const actions = [
    { label: 'Login as User', icon: LogIn, onClick: onImpersonate ? startImpersonation : undefined },
    { label: 'Book Shoot', icon: Camera, onClick: onBookShoot },
    { label: 'Notification Settings', text: 'Notifications', icon: Bell, onClick: onManageNotifications },
    { label: 'Reset Password', icon: KeyRound, onClick: onResetPassword },
  ].filter((action) => action.onClick);
  const tabClass = 'h-11 min-w-0 rounded-lg px-2 text-xs sm:text-sm';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(styles.dialog, "flex max-w-2xl flex-col gap-0 overflow-hidden rounded-2xl border border-border/75 p-0 shadow-2xl")}>
        <DialogHeader className="mt-0 flex min-h-16 shrink-0 flex-row items-center justify-between gap-2 space-y-0 border-b border-border/70 px-4 pr-16 text-left sm:pl-6">
          <DialogTitle className="text-base leading-tight">User Profile</DialogTitle>
          <DialogDescription className="sr-only">Account details, actions, and shoot history for {user.name}.</DialogDescription>
          {onEdit && (
            <Button type="button" variant="ghost" size="sm" className="min-h-11 gap-1.5 px-2 text-primary" onClick={onEdit}>
              <Pencil aria-hidden="true" className="h-4 w-4" /> Edit Profile
            </Button>
          )}
        </DialogHeader>

        <div className={cn(styles.body, "min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-3 sm:px-6 sm:pt-5")}>
          <div className="space-y-3 sm:space-y-4">
            <div className="flex min-w-0 items-center gap-3 rounded-xl border border-primary/15 bg-gradient-to-br from-primary/10 via-card to-card p-3 sm:gap-4 sm:p-4">
              <Avatar className="h-12 w-12 shrink-0 ring-2 ring-background sm:h-14 sm:w-14">
                <AvatarImage src={getAvatarUrl(user.avatar, user.role, user.gender, user.id)} alt="" />
                <AvatarFallback className="bg-primary/10 font-semibold text-primary">{getInitials(user.name)}</AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <h2 className="break-words text-lg font-semibold leading-tight tracking-tight sm:text-xl">{user.name}</h2>
                <p className="mt-0.5 break-words text-xs text-muted-foreground sm:text-sm">{user.email}</p>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  <Badge className="rounded-md border-primary/20 bg-primary/10 px-1.5 py-0 text-[11px] text-primary hover:bg-primary/10">{formatUserRoleLabel(user.role, roleLabelUser)}</Badge>
                  {secondaryRoleList.map((role) => (
                    <Badge key={role} variant="outline" className="rounded-md px-1.5 py-0 text-[11px]">{formatUserRoleLabel(role)}</Badge>
                  ))}
                </div>
              </div>
            </div>

            <AccountProfileShootStats query={shootsQuery} />

            {actions.length > 0 && (
              <div role="group" aria-label="Account actions" className={cn(styles.actions, "grid grid-cols-2 gap-2")}>
                {actions.map(({ label, text, icon: Icon, onClick }) => (
                  <Button
                    key={label}
                    type="button"
                    aria-label={text ? label : undefined}
                    variant={label === 'Login as User' ? 'secondary' : 'outline'}
                    className={cn('h-auto min-h-11 min-w-0 gap-1.5 whitespace-normal rounded-lg px-1.5 py-1.5 text-center text-xs leading-tight', label === 'Login as User' && 'border border-primary/20 bg-primary/10 text-primary hover:bg-primary/15')}
                    disabled={isStartingImpersonation}
                    onClick={onClick}
                  >
                    {label === 'Login as User' && isStartingImpersonation
                      ? <Loader2 aria-hidden="true" className="h-4 w-4" />
                      : <Icon aria-hidden="true" className="h-4 w-4" />}
                    {label === 'Login as User' && isStartingImpersonation ? 'Signing in…' : (text ?? label)}
                  </Button>
                ))}
              </div>
            )}

            <Tabs defaultValue="info">
              <TabsList aria-label="Account profile sections" className={cn('grid h-auto w-full rounded-xl p-1', canSeeActivityLog ? 'grid-cols-3' : 'grid-cols-2')}>
                <TabsTrigger value="info" className={tabClass}>Profile Info</TabsTrigger>
                {canSeeActivityLog && <TabsTrigger value="activity" className={tabClass}>Activity Log</TabsTrigger>}
                <TabsTrigger value="shoots" className={tabClass}>Shoots</TabsTrigger>
              </TabsList>

              <TabsContent value="info" className="mt-2.5 space-y-4 rounded-xl border border-border/70 bg-card p-3 sm:p-4">
                <div className="grid min-w-0 grid-cols-2 gap-4 break-words">

                  {user.phone && (
                    <div>
                      <p className="text-sm text-muted-foreground">Phone</p>
                      <p className="font-medium">{user.phone}</p>
                    </div>
                  )}
                  {readOfficePhone(user) && (
                    <div>
                      <p className="text-sm text-muted-foreground">Office Phone</p>
                      <p className="font-medium">{readOfficePhone(user)}</p>
                      {user.role === 'client' && (
                        <p className="text-xs text-muted-foreground">
                          {readShowOfficePhoneOnTour(user) ? 'Shown on branded tour' : 'Hidden on branded tour'}
                        </p>
                      )}
                    </div>
                  )}

                  {(user.company || user.role === 'client') && (
                    <div>
                      <p className="text-sm text-muted-foreground">Company</p>
                      <p className="font-medium">{user.company || 'Not added'}</p>
                      {open && user.role === 'client' && (
                        <BrokerageLogoCard userId={user.id} company={user.company} variant="summary" onEdit={onEdit} />
                      )}
                    </div>
                  )}

                  {(user.email_health?.status || canResendVerification) && (
                    <div className="col-span-2 rounded-lg border border-border/70 p-3">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm text-muted-foreground">Email Health</p>
                          <EmailHealthBadge emailHealth={user.email_health} />
                        </div>
                        {canResendVerification && onResendVerification && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="w-full sm:w-auto"
                            onClick={() => void onResendVerification(profileUser)}
                            disabled={isResendingVerification}
                          >
                            {isResendingVerification && <Loader2 aria-hidden="true" className="mr-2 h-4 w-4" />}
                            {isResendingVerification ? 'Sending...' : 'Resend verification'}
                          </Button>
                        )}
                      </div>
                      {resendFeedback && (
                        <p className={`mt-2 text-sm ${resendFeedback.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-destructive'}`}>
                          {resendFeedback.message}
                        </p>
                      )}
                      {user.email_health?.warning_message && (
                        <p className="mt-2 text-sm">{user.email_health.warning_message}</p>
                      )}
                      {user.email_health?.bounce_reason && (
                        <p className="mt-2 text-sm text-muted-foreground">
                          Last bounce: {user.email_health.bounce_reason}
                        </p>
                      )}
                    </div>
                  )}

                  {user.role === 'photographer' && addressVisibility !== 'hidden' && (user.address || user.city || user.state || user.zipcode || user.zip) && (
                    <div className="col-span-2">
                      <p className="text-sm text-muted-foreground">
                        {addressVisibility === 'full' ? 'Location' : 'Location (city / state / ZIP)'}
                      </p>
                      <p className="font-medium">
                        {[
                          addressVisibility === 'full' ? user.address : null,
                          user.city,
                          user.state,
                          user.zipcode || user.zip,
                        ].filter(Boolean).join(', ')}
                      </p>
                    </div>
                  )}

                  {user.role === 'photographer' && user.pending_address_change?.status === 'pending' && (
                    <div className="col-span-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3">
                      <p className="text-sm font-medium">Pending address change</p>
                      <p className="mt-1 text-sm">
                        {[
                          user.pending_address_change.street_address,
                          user.pending_address_change.city,
                          user.pending_address_change.state,
                          user.pending_address_change.zip,
                        ].filter(Boolean).join(', ') || 'City / state / ZIP only'}
                      </p>
                      {onReviewAddressChange && ['admin', 'superadmin'].includes(viewerRole) && (
                        <div className="mt-3 flex gap-2">
                          <Button
                            type="button"
                            size="sm"
                            disabled={isReviewingAddress}
                            onClick={() => void onReviewAddressChange(profileUser, 'approve')}
                          >
                            Approve
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isReviewingAddress}
                            onClick={() => void onReviewAddressChange(profileUser, 'reject')}
                          >
                            Reject
                          </Button>
                        </div>
                      )}
                    </div>
                  )}

                  <div>
                    <p className="text-sm text-muted-foreground">Account Rep</p>
                    <p className="font-medium">{accountRep || 'Unassigned'}</p>
                  </div>

                  {user.role === 'client' && profileUser.created_by_name && (
                    <div>
                      <p className="text-sm text-muted-foreground">Created By</p>
                      <p className="font-medium">{profileUser.created_by_name || profileUser.createdBy || 'N/A'}</p>
                    </div>
                  )}


                  {user.createdAt && (
                    <div>
                      <p className="text-sm text-muted-foreground">Account Created</p>
                      <p className="font-medium">
                        {format(new Date(user.createdAt), "PPP")}
                      </p>
                    </div>
                  )}

                  {user.lastLogin && (
                    <div>
                      <p className="text-sm text-muted-foreground">Last Login</p>
                      <p className="font-medium">
                        {format(new Date(user.lastLogin), "PPP 'at' p")}
                      </p>
                    </div>
                  )}
                  {user.role === 'salesRep' && repDetails && (
                    <div className="col-span-2 rounded-lg border border-dashed border-border/70 p-3 space-y-2">
                      <div>
                        <p className="text-sm text-muted-foreground">Payout Email</p>
                        <p className="font-medium">{repDetails.payoutEmail || "—"}</p>
                      </div>
                      {repDetails.payoutFrequency && (
                        <div>
                          <p className="text-sm text-muted-foreground">Payout Frequency</p>
                          <p className="font-medium capitalize">{repDetails.payoutFrequency}</p>
                        </div>
                      )}
                      {repDetails.salesCategories?.length ? (
                        <div>
                          <p className="text-sm text-muted-foreground">Sales Categories</p>
                          <p className="font-medium">{repDetails.salesCategories.join(", ")}</p>
                        </div>
                      ) : null}
                      {typeof repDetails.autoApprovePayouts === 'boolean' && (
                        <div>
                          <p className="text-sm text-muted-foreground">Auto Approvals</p>
                          <p className="font-medium">
                            {repDetails.autoApprovePayouts ? "Enabled" : "Requires manual approval"}
                          </p>
                        </div>
                      )}
                      {typeof repDetails.smsEnabled === 'boolean' && (
                        <div>
                          <p className="text-sm text-muted-foreground">SMS Outreach</p>
                          <p className="font-medium">{repDetails.smsEnabled ? "Allowed" : "Disabled"}</p>
                        </div>
                      )}
                      {repDetails.notes && (
                        <div>
                          <p className="text-sm text-muted-foreground">Internal Notes</p>
                          <p className="font-medium">{repDetails.notes}</p>
                        </div>
                      )}
                      {canSeeSensitiveRepData && repDetails.commissionPercentage !== undefined && (
                        <div>
                          <p className="text-sm text-muted-foreground">Commission %</p>
                          <p className="font-medium">{repDetails.commissionPercentage}%</p>
                        </div>
                      )}
                      {canSeeSensitiveRepData && repDetails.homeAddress && (
                        <div>
                          <p className="text-sm text-muted-foreground">Home Address</p>
                          <p className="font-medium">
                            {[repDetails.homeAddress.line1, repDetails.homeAddress.line2, repDetails.homeAddress.city, repDetails.homeAddress.state, repDetails.homeAddress.postalCode]
                              .filter(Boolean)
                              .join(", ")}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {user.companyNotes && (
                  <div className="mt-4">
                    <p className="text-sm text-muted-foreground">Company Notes</p>
                    <p className="mt-1">{user.companyNotes}</p>
                  </div>
                )}

              </TabsContent>

              {canSeeActivityLog && (
                <TabsContent value="activity" className="mt-2.5 rounded-xl border border-border/70 bg-card p-3 sm:p-4">
                  <div className="space-y-4">
                    {isLoadingActivity ? (
                      <div className="flex min-h-32 items-center justify-center text-sm text-muted-foreground">
                        <Loader2 className="mr-2 h-4 w-4" /> Loading activity…
                      </div>
                    ) : activityError ? (
                      <div className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm">
                        <p className="flex items-center gap-2"><AlertCircle className="h-4 w-4" />{activityError}</p>
                        <Button variant="outline" size="sm" onClick={() => setActivityReloadKey((key) => key + 1)}>
                          <RefreshCw className="mr-2 h-4 w-4" /> Retry
                        </Button>
                      </div>
                    ) : activities.length === 0 ? (
                      <div className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">
                        No account activity has been recorded yet.
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {activities.map(activity => (
                          <div key={activity.id} className="border-b pb-3 last:border-b-0">
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <p className="font-medium">{activity.title}</p>
                                {activity.description && <p className="mt-1 text-sm text-muted-foreground">{activity.description}</p>}
                              </div>
                              <Badge variant="outline">{activity.source || activity.type.replace(/_/g, ' ')}</Badge>
                            </div>
                            <p className="mt-2 text-sm text-muted-foreground">
                              {format(new Date(activity.timestamp), "PPP 'at' p")}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </TabsContent>
              )}

              <TabsContent value="shoots" className="mt-2.5">
                <AccountProfileShootsPanel query={shootsQuery} canOpenShoot={canOpenShoot} />
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
