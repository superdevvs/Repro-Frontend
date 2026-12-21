import { usePageLoading } from '@/hooks/use-page-loading';

import React, { useState } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { SettingsNavigation } from '@/pages/settings/SettingsNavigation';
import { resolveSettingsTab, type SettingsTab } from '@/pages/settings/settingsSections';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerDescription } from '@/components/ui/drawer';
import { useAuth } from '@/components/auth/AuthProvider';
import { useToast } from '@/hooks/use-toast';
import { ImageUpload } from '@/components/profile/ImageUpload';
import { BrokerageLogoCard } from '@/components/profile/BrokerageLogoCard';
import { usePermission } from '@/hooks/usePermission';
import { IntegrationsSettingsContent } from '@/pages/IntegrationsSettings';
import { ToursSection } from '@/components/integrations/sections/ToursSection';
import { CouponsList } from '@/components/coupons/CouponsList';
import { CreateCouponDialog } from '@/components/coupons/CreateCouponDialog';
import { MessageSquare, Plus, Camera } from 'lucide-react';
import axios from 'axios';
import { API_BASE_URL } from '@/config/env';
import { canOpenSchedulingSettings } from '@/config/schedulingSettings';
import WatermarkEditor from '@/components/settings/WatermarkEditor';
import { RobbieSettings } from '@/components/settings/RobbieSettings';
import { hasMonitorRole } from '@/features/server-monitor/client';
import OverviewWithServer from '@/features/server-monitor/OverviewWithServer';
import { useHiddenSystemMonitor } from '@/pages/settings/useHiddenSystemMonitor';
import { useSelfProfileSave } from '@/hooks/useSelfProfileSave';
import { ServiceAreaAssignmentTool } from '@/components/photographers/ServiceAreaAssignmentTool';
import { TestShootPanel } from '@/components/photographers/TestShootPanel';
import { getOnboardingConfig, type RoleKey } from '@/features/dashboard/config/dashboardOnboardingConfig';
import { requestDashboardOnboardingReplay } from '@/lib/dashboardOnboardingEvents';
import { SettingsBrandingTab } from '@/pages/settings/SettingsBrandingTab';
import { NotificationPreferencesCard } from '@/components/settings/NotificationPreferencesCard';
import { CheckinSettings } from '@/features/checkins/Settings';
import { photographerSettingsDestination } from '@/pages/photographerAccountNavigation';
import { AiEditingProviderSettings } from '@/components/settings/AiEditingProviderSettings';
import { DesktopEditingSettings } from '@/components/settings/DesktopEditingSettings';
import { StandingEditorNotesSettings } from '@/components/settings/StandingEditorNotesSettings';
import { canManageStandingEditorNotes, canReadStandingEditorNotes } from '@/utils/standingEditorNotes';
import { EditorPreferencesCard } from '@/components/settings/EditorPreferencesCard';
import { formatUserRoleLabel } from '@/utils/userRoleLabels';
import { ShortLinkSettings } from '@/components/settings/ShortLinkSettings';
import { ProfileActivityCard } from '@/components/profile/ProfileActivityCard';
import { ProfileSecurityCard } from '@/components/profile/ProfileSecurityCard';

const BASE_TABS = ['profile', 'account', 'branding', 'notifications', 'desktop-editing'] as const;
const SchedulingCatalog = React.lazy(() => import('./SchedulingSettings').then(module => ({ default: module.SchedulingCatalog })));

// Roles that participate in the dashboard onboarding tour. `role` is treated as
// a RoleKey only when it is one of these values.
const ONBOARDED_ROLES: RoleKey[] = ['client', 'photographer', 'salesRep', 'editing_manager', 'editor'];

type TabValue = SettingsTab;

const Settings = () => {
  const { user, role, isImpersonating } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const { pathname, hash } = useLocation();
  const { saveProfile } = useSelfProfileSave();  const permission = usePermission();
  const integrationsPermission = permission.forResource('integrations');
  const canViewIntegrations = integrationsPermission.canView();
  const couponsPermission = permission.forResource('coupons');
  const canViewCoupons = couponsPermission.canView();
  const canCreateCoupons = couponsPermission.canCreate();
  const canViewWatermark = permission.can('watermark-settings', 'view');
  const canViewRobbieSettings = permission.can('robbie-settings', 'view');
  const canViewServiceAreas = permission.forResource('accounts').canView();
  const canViewScheduling = canOpenSchedulingSettings(role) && permission.can('scheduling-settings', 'view');
  const [createCouponOpen, setCreateCouponOpen] = React.useState(false);
  const [searchParams] = useSearchParams();
  // Use clientId from URL if present (for admin editing), otherwise use logged-in user's id
  const clientIdFromUrl = searchParams.get('clientId');
  const clientIdForStorage = clientIdFromUrl || (user?.id ? String(user.id) : 'default');
  const storageKey = React.useCallback((key: string) => `client-${clientIdForStorage}-${key}`, [clientIdForStorage]);
  const [avatar, setAvatar] = React.useState(user?.avatar || '');
  const [brandLogo, setBrandLogo] = React.useState('');
  const [brandingLoading, setBrandingLoading] = React.useState(false);
  const [brandBanner, setBrandBanner] = React.useState('');
  const [primaryColor, setPrimaryColor] = React.useState('#1a56db');
  const [secondaryColor, setSecondaryColor] = React.useState('#7e3af2');
  const [brandAbout, setBrandAbout] = React.useState('');
  const [heroHeadline, setHeroHeadline] = React.useState('');
  const [heroSubtitle, setHeroSubtitle] = React.useState('');
  const [heroImage, setHeroImage] = React.useState('');
  const [facebookUrl, setFacebookUrl] = React.useState('');
  const [linkedinUrl, setLinkedinUrl] = React.useState('');
  const [instagramUrl, setInstagramUrl] = React.useState('');
  const [showMap, setShowMap] = React.useState(false);
  const [bio, setBio] = React.useState(user?.bio || '');
  const [name, setName] = useState(user?.name || '');
  const [accountForm, setAccountForm] = React.useState({
    email: user?.email || '',
    phone: user?.phone || '',
    company: user?.company || '',
    timezone: user?.timezone || 'America/New_York',
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [isSaving, setIsSaving] = useState(false);
  const [avatarDrawerOpen, setAvatarDrawerOpen] = useState(false);
  const monitorAccess = useHiddenSystemMonitor(user?.id,
    !isImpersonating && hasMonitorRole(role || user?.role, user?.secondary_roles),
    () => toast({ title: 'System Monitor unlocked', description: 'The monitor tab is now available in Settings for this session.' }));
  const showSystemOverviewTab = monitorAccess.unlocked;

  // Compute the onboarding block directly from the authenticated user without
  // calling useDashboardOnboarding (avoids duplicate sidebar-state emissions).
  // The Settings_Replay_Entry is shown only when the user's role is an onboarded
  // role, the onboarding state is eligible, and the replay cap has been reached.
  const shouldShowSettingsReplay = React.useMemo(() => {
    const isOnboardedRole = !!role && ONBOARDED_ROLES.includes(role as RoleKey);
    if (!isOnboardedRole) {
      return false;
    }

    const config = getOnboardingConfig(role as RoleKey);
    const block = user?.metadata?.preferences?.[config.onboardingKey];
    const eligible = block?.eligible === true;

    // Always offer a replay path here while the user is eligible. This is the
    // mobile-reachable entry (the sidebar "Take tour" button is desktop-only and
    // also hides once the replay cap is reached), so Settings must remain
    // available before and after the cap. REPLAY_CAP enforcement still lives in
    // the hook, which ignores replays once the cap is hit.
    return eligible;
  }, [role, user]);

  const handleReplayDashboardTour = React.useCallback(() => {
    if (!role) {
      return;
    }
    requestDashboardOnboardingReplay(role as RoleKey);
    navigate('/dashboard');
  }, [navigate, role]);

  const availableTabs = React.useMemo<TabValue[]>(() => {
    // Hide branding tab for photographer, editor, and editing_manager roles
    const hideBranding = ['photographer', 'editor', 'editing_manager'].includes(role || '');
    const tabs: TabValue[] = [...BASE_TABS].filter(tab => !(tab === 'branding' && hideBranding)
      && (tab !== 'desktop-editing' || ['admin', 'superadmin', 'editing_manager'].includes(role ?? '')));
    if (canViewScheduling) {
      tabs.push('scheduling');
    }
    if (canViewCoupons) {
      tabs.push('coupons');
    }
    if (canViewIntegrations) {
      tabs.push('integrations');
    }
    if (canViewWatermark) {
      tabs.push('watermark');
    }
    if (canViewRobbieSettings) {
      tabs.push('robbie');
    }
    if (canReadStandingEditorNotes(role)) tabs.push('standing-notes');
    if (role === 'superadmin') tabs.push('ai-editing');
    if (canViewServiceAreas) {
      tabs.push('service-areas');
    }
    if (showSystemOverviewTab) tabs.push('overview');
    return tabs;
  }, [canViewCoupons, canViewIntegrations, canViewRobbieSettings, canViewScheduling, canViewServiceAreas, canViewWatermark, role, showSystemOverviewTab]);

  const getValidTab = React.useCallback(
    (tabParam: string | null): TabValue => {
      return resolveSettingsTab(tabParam, availableTabs);
    },
    [availableTabs]
  );

  React.useEffect(() => {
    const storedAvatar = localStorage.getItem(storageKey('avatar'));
    if (storedAvatar) setAvatar(storedAvatar);

    // Load branding from API
    const userId = clientIdFromUrl || user?.id;
    if (userId) {
      setBrandingLoading(true);
      const token = localStorage.getItem('authToken') || localStorage.getItem('token');
      axios.get(`${API_BASE_URL}/api/users/${userId}/branding`, {
        headers: { Authorization: `Bearer ${token}` },
      }).then(({ data }) => {
        const b = data?.data?.branding;
        setBrandLogo(b?.logo ?? '');
        setBrandBanner(b?.banner ?? '');
        setPrimaryColor(b?.primary_color ?? '#1a56db');
        setSecondaryColor(b?.secondary_color ?? '#7e3af2');
        setBrandAbout(b?.about ?? '');
        setHeroHeadline(b?.hero_headline ?? '');
        setHeroSubtitle(b?.hero_subtitle ?? '');
        setHeroImage(b?.hero_image ?? '');
        setFacebookUrl(b?.facebook_url ?? '');
        setLinkedinUrl(b?.linkedin_url ?? '');
        setInstagramUrl(b?.instagram_url ?? '');
        setShowMap(Boolean(b?.show_map));
      }).catch((err) => console.error('Failed to load branding:', err))
        .finally(() => setBrandingLoading(false));
    }
  }, [clientIdFromUrl, storageKey, user?.id]);

  React.useEffect(() => {
    setName(user?.name || '');
    setBio(user?.bio || '');
    setAvatar(user?.avatar || '');
    setAccountForm({
      email: user?.email || '',
      phone: user?.phone || '',
      company: user?.company || '',
      timezone: user?.timezone || 'America/New_York',
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    });
  }, [user?.avatar, user?.bio, user?.company, user?.email, user?.name, user?.phone, user?.timezone]);

  const [activeTab, setActiveTab] = React.useState<TabValue>(() => getValidTab(searchParams.get('tab')));
  usePageLoading(permission.isLoading || (activeTab === 'branding' && brandingLoading));

  React.useEffect(() => {
    if (permission.isLoading) return;
    const nextTab = getValidTab(searchParams.get('tab'));
    setActiveTab((current) => (current === nextTab ? current : nextTab));
  }, [searchParams, getValidTab, permission.isLoading]);

  React.useEffect(() => {
    const requestedTab = searchParams.get('tab');
    if (permission.isLoading || !requestedTab || availableTabs.includes(requestedTab as TabValue)) {
      return;
    }

    const nextParams = new URLSearchParams(searchParams);
    const resolved = resolveSettingsTab(requestedTab, availableTabs);
    if (resolved === 'profile') nextParams.delete('tab');
    else nextParams.set('tab', resolved);
    navigate({ pathname, search: nextParams.toString(), hash }, { replace: true });
  }, [availableTabs, hash, navigate, pathname, permission.isLoading, searchParams]);

  const handleTabChange = (value: string) => {
    if (value !== 'account') monitorAccess.recordInteraction(value);
    const nextTab = getValidTab(value);
    setActiveTab(nextTab);

    const nextParams = new URLSearchParams(searchParams);
    if (nextTab === 'profile') {
      nextParams.delete('tab');
    } else {
      nextParams.set('tab', nextTab);
    }

    navigate({ pathname, search: nextParams.toString(), hash }, { replace: true });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);

    try {
      const payload: Record<string, string> = {};
      if (name && name !== user?.name) payload.name = name;
      if (bio !== (user?.bio || '')) payload.bio = bio;
      // Only include avatar if it's a valid URL (not a blob URL)
      if (avatar && avatar !== user?.avatar && !avatar.startsWith('blob:')) {
        payload.avatar = avatar;
      }

      // Only call API if there are changes
      if (Object.keys(payload).length > 0) {
        const result = await saveProfile(payload);
        if (result.reauthRequired) {
          return;
        }
      }

      toast({
        title: "Profile Updated",
        description: "Your profile information has been saved.",
      });
    } catch (error) {
      console.error('Error saving profile:', error);
      toast({
        title: "Error",
        description: "Failed to save profile. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();

    const userId = clientIdFromUrl || user?.id;
    if (!userId) return;

    try {
      const token = localStorage.getItem('authToken') || localStorage.getItem('token');
      await axios.put(
        `${API_BASE_URL}/api/users/${userId}/branding`,
        {
          branding: {
            ...(!(role === 'client' || clientIdFromUrl) ? { logo: brandLogo || null } : {}),
            banner: brandBanner || null,
            primary_color: primaryColor,
            secondary_color: secondaryColor,
            about: brandAbout || null,
            hero_headline: heroHeadline || null,
            hero_subtitle: heroSubtitle || null,
            hero_image: heroImage || null,
            facebook_url: facebookUrl || null,
            linkedin_url: linkedinUrl || null,
            instagram_url: instagramUrl || null,
            show_map: showMap,
          },
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        }
      );

      toast({
        title: "Branding Updated",
        description: "Your branding settings have been saved.",
      });
    } catch (error: unknown) {
      console.error('Error saving branding:', error);
      toast({
        title: "Error",
        description:
          (axios.isAxiosError<{ error?: string }>(error) && error.response?.data?.error) ||
          "Failed to save branding settings",
        variant: "destructive",
      });
    }
  };

  const handleAvatarChange = async (url: string) => {
    // Don't save blob URLs to the backend - they're only valid locally
    if (url.startsWith('blob:')) {
      console.log('Skipping backend save for blob URL');
      return;
    }
    
    // Save to backend immediately for better UX
    // Empty string means user is removing their avatar - send null to clear it
    try {
      const result = await saveProfile({ avatar: url || null });
      setAvatar(url);
      localStorage.setItem(storageKey('avatar'), url);
      if (!result.reauthRequired) {
        toast({
          title: url ? "Avatar saved" : "Avatar removed",
          description: url ? "Your profile photo has been saved to your account." : "Your profile photo has been removed.",
        });
      }
    } catch (error) {
      console.error('Error saving avatar:', error);
      throw error;
    }
  };

  const handleLogoChange = (url: string) => {
    setBrandLogo(url);
  };

  const handleAccountInputChange = (
    event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
  ) => {
    const { name, value } = event.target;
    setAccountForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSaveAccountSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);

    try {
      const result = await saveProfile({
        email: accountForm.email,
        current_password:
          accountForm.email !== user?.email || accountForm.newPassword
            ? accountForm.currentPassword
            : undefined,
        phone_number: accountForm.phone,
        company_name: accountForm.company,
        timezone: accountForm.timezone,
        new_password: accountForm.newPassword || undefined,
        new_password_confirmation: accountForm.confirmPassword || undefined,
      });

      if (result.reauthRequired) {
        return;
      }

      setAccountForm((prev) => ({
        ...prev,
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
      }));

      toast({
        title: "Account Updated",
        description: result.message || "Your account settings have been saved.",
      });
    } catch (error) {
      console.error('Error saving account settings:', error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to save account settings.",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleBannerChange = (url: string) => {
    setBrandBanner(url);
  };

  return (
    <DashboardLayout>
      <div className="space-y-3 md:space-y-4">
        <PageHeader
          title="Settings"
          description="Account preferences and dashboard configuration."
          compactTitleOnMobile
        />

          <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-4">
            <SettingsNavigation availableTabs={availableTabs} activeTab={activeTab} onTabChange={handleTabChange} onTabInteraction={monitorAccess.recordInteraction}>
            {showSystemOverviewTab && <TabsContent value="overview"><OverviewWithServer /></TabsContent>}
            <TabsContent value="profile" className="space-y-4">
              <form onSubmit={handleSaveProfile} className="space-y-4">
                {/* Avatar + Identity Card */}
                <Card>
                  <CardHeader className="p-4">
                    <div className="flex items-center gap-4">
                      <div className="relative group shrink-0">
                        <Avatar className="h-14 w-14 border border-muted">
                          <AvatarImage src={avatar || user?.avatar} alt={user?.name} />
                          <AvatarFallback className="text-2xl">{user?.name?.charAt(0) || 'U'}</AvatarFallback>
                        </Avatar>
                        <button
                          type="button"
                          onClick={() => setAvatarDrawerOpen(true)}
                          aria-label="Change profile picture"
                          className="absolute inset-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <span className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border bg-background shadow-sm"><Camera className="h-4 w-4" /></span>
                        </button>
                        <Drawer open={avatarDrawerOpen} onOpenChange={setAvatarDrawerOpen}>
                          <DrawerContent className="max-h-[80dvh]">
                            <DrawerHeader className="pb-2">
                              <DrawerTitle>Profile Picture</DrawerTitle>
                              <DrawerDescription>
                                Upload a new profile picture
                              </DrawerDescription>
                            </DrawerHeader>
                            <div className="px-4 pb-6 flex justify-center">
                              <ImageUpload onChange={async (url) => { await handleAvatarChange(url); setAvatarDrawerOpen(false); }} initialImage={avatar} />
                            </div>
                          </DrawerContent>
                        </Drawer>
                      </div>
                      <div className="flex-1 space-y-1 min-w-0">
                        <h2 className="text-base font-semibold truncate">{name || user?.name || 'Your Name'}</h2>
                        <p className="text-sm text-muted-foreground truncate">{user?.email}</p>
                        <span className="inline-block mt-1 text-xs font-medium px-2.5 py-0.5 rounded-full bg-primary/10 text-primary capitalize">
                          {formatUserRoleLabel(role, user)}
                        </span>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {role === 'client' && user?.id && (
                      <BrokerageLogoCard userId={user.id} company={user.company} disabled={isSaving} />
                    )}
                    <div className="space-y-2">
                      <div className="space-y-2">
                        <label htmlFor="name" className="text-sm font-medium">
                          Full Name
                        </label>
                        <Input 
                          id="name" 
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="bio" className="text-sm font-medium">
                        Bio
                      </label>
                      <Textarea
                        id="bio"
                        className="min-h-[64px]"
                        rows={2}
                        value={bio}
                        placeholder="Write a short bio about yourself"
                        onChange={(e) => setBio(e.target.value)}
                      />
                      <p className="text-xs text-muted-foreground">Brief description for your profile. Max 300 characters.</p>
                    </div>
                  </CardContent>
                  <CardFooter className="border-t pt-4 flex justify-end">
                    <Button type="submit" disabled={isSaving}>
                      {isSaving ? 'Saving...' : 'Save Changes'}
                    </Button>
                  </CardFooter>
                </Card>
              </form>

              {shouldShowSettingsReplay && (
                <Card data-onboarding-target="settings-replay-entry">
                  <CardHeader>
                    <CardTitle className="text-base">Replay dashboard tour</CardTitle>
                    <CardDescription>
                      Revisit the guided tour of your dashboard.
                    </CardDescription>
                  </CardHeader>
                  <CardFooter className="border-t pt-4 flex justify-end">
                    <Button type="button" variant="outline" onClick={handleReplayDashboardTour}>
                      Replay dashboard tour
                    </Button>
                  </CardFooter>
                </Card>
              )}

              {role === 'editor' && <EditorPreferencesCard />}
            </TabsContent>

            <TabsContent value="account" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Account & security</CardTitle>
                  <CardDescription>
                    Contact details, timezone and password.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSaveAccountSettings} className="space-y-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-2">
                        <label htmlFor="email" className="text-sm font-medium">
                          Email Address
                        </label>
                        <Input
                          id="email"
                          name="email"
                          type="email"
                          placeholder="you@example.com"
                          value={accountForm.email}
                          onChange={handleAccountInputChange}
                        />
                        <p className="text-xs text-muted-foreground">
                          Changing your email requires your current password.
                        </p>
                      </div>

                      <div className="space-y-2">
                        <label htmlFor="phone" className="text-sm font-medium">
                          Phone Number
                        </label>
                        <Input 
                          id="phone" 
                          name="phone"
                          type="tel" 
                          placeholder="+1 (555) 123-4567"
                          value={accountForm.phone}
                          onChange={handleAccountInputChange}
                        />
                      </div>

                      <div className="space-y-2">
                        <label htmlFor="company" className="text-sm font-medium">
                          Company
                        </label>
                        <Input 
                          id="company" 
                          name="company"
                          type="text" 
                          placeholder="Your company name"
                          value={accountForm.company}
                          onChange={handleAccountInputChange}
                        />
                      </div>

                      <div className="space-y-2">
                        <label htmlFor="timezone" className="text-sm font-medium">
                          Timezone
                        </label>
                        <select
                          id="timezone"
                          name="timezone"
                          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                          value={accountForm.timezone}
                          onChange={handleAccountInputChange}
                        >
                          <option value="America/New_York">Eastern Time (ET)</option>
                          <option value="America/Chicago">Central Time (CT)</option>
                          <option value="America/Denver">Mountain Time (MT)</option>
                          <option value="America/Los_Angeles">Pacific Time (PT)</option>
                          <option value="America/Anchorage">Alaska Time (AKT)</option>
                          <option value="Pacific/Honolulu">Hawaii Time (HT)</option>
                        </select>
                      </div>

                    </div>
                    <details className="rounded-lg border p-3" open={accountForm.email !== user?.email || undefined}>
                      <summary className="cursor-pointer text-sm font-medium">Change password or verify an email change</summary>
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <div className="space-y-2">
                        <label htmlFor="current-password" className="text-sm font-medium">
                          Current Password
                        </label>
                        <Input
                          id="current-password"
                          name="currentPassword"
                          type="password"
                          value={accountForm.currentPassword}
                          onChange={handleAccountInputChange}
                        />
                      </div>

                      <div className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
                        <div className="space-y-2">
                          <label htmlFor="new-password" className="text-sm font-medium">
                            New Password
                          </label>
                          <Input
                            id="new-password"
                            name="newPassword"
                            type="password"
                            value={accountForm.newPassword}
                            onChange={handleAccountInputChange}
                          />
                        </div>
                        <div className="space-y-2">
                          <label htmlFor="confirm-password" className="text-sm font-medium">
                            Confirm Password
                          </label>
                          <Input
                            id="confirm-password"
                            name="confirmPassword"
                            type="password"
                            value={accountForm.confirmPassword}
                            onChange={handleAccountInputChange}
                          />
                        </div>
                      </div>
                    </div>
                    </details>

                    <div className="flex justify-end">
                      <Button type="submit" disabled={isSaving}>
                        {isSaving ? 'Saving...' : 'Update Account'}
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
              {role === 'editor' && (
                <div className="grid gap-6 lg:grid-cols-2">
                  <ProfileActivityCard />
                  <ProfileSecurityCard />
                </div>
              )}
            </TabsContent>

            <SettingsBrandingTab
              portfolioUserId={clientIdFromUrl || user?.id}
              brokerageLogoUserId={role === 'client' || clientIdFromUrl ? clientIdFromUrl || user?.id : undefined}
              onSubmit={handleSaveBranding}
              brandLogo={brandLogo}
              onLogoChange={handleLogoChange}
              brandBanner={brandBanner}
              onBannerChange={handleBannerChange}
              primaryColor={primaryColor}
              onPrimaryColorChange={setPrimaryColor}
              secondaryColor={secondaryColor}
              onSecondaryColorChange={setSecondaryColor}
              brandAbout={brandAbout}
              onBrandAboutChange={setBrandAbout}
              heroHeadline={heroHeadline}
              onHeroHeadlineChange={setHeroHeadline}
              heroSubtitle={heroSubtitle}
              onHeroSubtitleChange={setHeroSubtitle}
              heroImage={heroImage}
              onHeroImageChange={setHeroImage}
              facebookUrl={facebookUrl}
              onFacebookUrlChange={setFacebookUrl}
              linkedinUrl={linkedinUrl}
              onLinkedinUrlChange={setLinkedinUrl}
              instagramUrl={instagramUrl}
              onInstagramUrlChange={setInstagramUrl}
              showMap={showMap}
              onShowMapChange={setShowMap}
            />

            <TabsContent value="notifications" className="space-y-4">
              {!clientIdFromUrl && !isImpersonating && user?.id && role && <CheckinSettings key={user.id} role={role} />}
              <NotificationPreferencesCard />
            </TabsContent>

            {canViewScheduling && (
              <TabsContent value="scheduling">
                <React.Suspense fallback={<p role="status" className="py-6 text-sm text-muted-foreground">Loading scheduling catalog…</p>}>
                  <SchedulingCatalog embedded />
                </React.Suspense>
              </TabsContent>
            )}

            {canViewCoupons && (
              <TabsContent value="coupons" className="space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-lg font-semibold">Discounts</h3>
                    <p className="text-sm text-muted-foreground">
                      Manage discount codes and discounts
                    </p>
                  </div>
                  {canCreateCoupons && (
                    <>
                      <Button onClick={() => setCreateCouponOpen(true)}>
                        <Plus className="h-4 w-4 mr-2" />
                        Create Discount
                      </Button>
                      <CreateCouponDialog open={createCouponOpen} onOpenChange={setCreateCouponOpen} />
                    </>
                  )}
                </div>
                <CouponsList />
              </TabsContent>
            )}

            {canViewIntegrations && (
              <TabsContent value="integrations" className="space-y-6">
                <div className="space-y-4">
                  <ShortLinkSettings />

                  <ToursSection
                    onOpenSettings={() => {
                      document.getElementById('api-integrations')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                  />

                  {/* SMS / Telnyx Settings Card */}
                  <Card className="border-primary/20">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-base">
                          <MessageSquare className="h-5 w-5 text-primary" />
                          SMS Settings (Telnyx)
                        </CardTitle>
                        <CardDescription>
                          Configure your Telnyx sender and messaging settings
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <Button onClick={() => navigate('/messaging/settings')}>
                        <MessageSquare className="mr-2 h-4 w-4" />
                        Open SMS Settings
                      </Button>
                    </CardContent>
                  </Card>

                  {/* API Integrations Section */}
                  <div id="api-integrations" className="space-y-4 border-t pt-4">
                    <div>
                      <h3 className="text-lg font-semibold mb-2">API Integrations</h3>
                      <p className="text-sm text-muted-foreground">
                        Manage property data, publishing, tours and external API access.
                      </p>
                    </div>
                    <IntegrationsSettingsContent />
                  </div>
                </div>
              </TabsContent>
            )}

            {canViewWatermark && (
              <TabsContent value="watermark" className="space-y-6">
                <WatermarkEditor />
              </TabsContent>
            )}

            {canViewRobbieSettings && (
              <TabsContent value="robbie" className="space-y-6">
                <RobbieSettings />
              </TabsContent>
            )}

            {role === 'superadmin' && <TabsContent value="ai-editing" className="space-y-6"><AiEditingProviderSettings /></TabsContent>}
            {['admin', 'superadmin', 'editing_manager'].includes(role ?? '') && <TabsContent value="desktop-editing" className="space-y-6"><DesktopEditingSettings /></TabsContent>}
            {canReadStandingEditorNotes(role) && <TabsContent value="standing-notes" className="space-y-6"><StandingEditorNotesSettings canManage={canManageStandingEditorNotes(role)} /></TabsContent>}
            {canViewServiceAreas && (
              <TabsContent value="service-areas" className="space-y-6">
                <div>
                  <h3 className="text-lg font-semibold">Service Area Assignment</h3>
                  <p className="text-sm text-muted-foreground">
                    Assign region, state, or area service-area values to photographers. Preview matches before committing.
                  </p>
                </div>
                <ServiceAreaAssignmentTool />
                <details className="rounded-lg border p-4"><summary className="cursor-pointer text-sm font-medium">Test service-area matching</summary><div className="mt-3"><TestShootPanel /></div></details>
              </TabsContent>
            )}

            </SettingsNavigation>
          </Tabs>
      </div>
    </DashboardLayout>
  );
};

function SettingsPage() {
  const { user, role } = useAuth();
  const [searchParams] = useSearchParams();
  if ((role || user?.role) === 'photographer' && !hasMonitorRole(role || user?.role, user?.secondary_roles)) {
    return <Navigate to={photographerSettingsDestination(searchParams)} replace />;
  }
  return <Settings />;
}

export default SettingsPage;
