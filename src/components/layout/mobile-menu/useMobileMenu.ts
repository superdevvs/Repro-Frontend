
import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '@/components/auth/AuthProvider';
import { getAccountingMode, accountingConfigs } from '@/config/accountingConfig';
import { OLD_DASHBOARD_URL, canViewOldDashboard } from '@/config/oldDashboard';
import { usePermission } from '@/hooks/usePermission';
import { canUseEmailWorkspace } from '@/utils/messagingRoles';
import { MESSAGING_SUPPORT_URL } from '@/pages/messaging/messagingSupport';
import { useLinkedSharedVisibility } from '@/hooks/useLinkedSharedVisibility';
import { canOpenListingStudioInAiEditing, canUseListingStudio, listingStudioIsExternal, listingStudioHref } from '@/utils/listingStudio';
import { canOpenSchedulingSettings, LEGACY_SCHEDULING_SETTINGS_PATH } from '@/config/schedulingSettings';

export interface MobileMenuItem {
  to: string;
  icon: string;
  label: string;
  isActive: boolean;
  visible: boolean;
  external?: boolean;
  badgeChannel?: 'email' | 'sms' | 'call';
}

export const useMobileMenu = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const location = useLocation();
  const { pathname } = location;
  const { role, user, isImpersonating, logout } = useAuth();
  const permission = usePermission();
  const canViewEmail = canUseEmailWorkspace(role) && permission.can('messaging-email', 'view');
  const canViewAiEditing = permission.can('ai-editing', 'view');
  const canViewSettings = permission.can('settings', 'view');
  const showStandaloneScheduling = canOpenSchedulingSettings(role)
    && permission.can('scheduling-settings', 'view')
    && !canViewSettings;
  const showStandaloneListingStudio = canUseListingStudio(role, user?.secondary_roles)
    && !canOpenListingStudioInAiEditing(user?.role ?? role, canViewAiEditing, isImpersonating, user?.isActive);
  const linkedSharedVisibility = useLinkedSharedVisibility();
  const canViewShared = linkedSharedVisibility.data.hasLinkedAccounts;

  const toggleMenu = () => {
    setIsMenuOpen(!isMenuOpen);
  };

  const closeMenu = () => {
    setIsMenuOpen(false);
  };

  const handleLogout = () => {
    closeMenu();
    logout();
  };

  // Get accounting label based on role
  const getAccountingLabel = () => {
    const accountingMode = getAccountingMode(role);
    return accountingConfigs[accountingMode].sidebarLabel;
  };

  // Define menu items based on effective permissions
  const menuItems: MobileMenuItem[] = [
    {
      to: "/dashboard",
      icon: "Home",
      label: "Dashboard",
      isActive: pathname === '/dashboard',
      visible: permission.can('dashboard', 'view'),
    },
    {
      to: "/book-shoot",
      icon: "Clipboard",
      label: "Book",
      isActive: pathname === '/book-shoot',
      visible: permission.can('book-shoot', 'create'),
    },
    {
      to: "/shoot-history",
      icon: "Calendar",
      label: "Shoots",
      isActive: pathname === '/shoot-history' || pathname.startsWith('/shoots'),
      visible: permission.can('shoots', 'view'),
    },
    {
      to: "/shared",
      icon: "Link2",
      label: "Shared",
      isActive: pathname === '/shared',
      visible: canViewShared,
    },
    {
      to: "/availability",
      icon: "Calendar",
      label: "Availability",
      isActive: pathname === '/availability',
      visible: role !== 'client' && permission.can('availability', 'view'),
    },
    {
      to: "/chat-with-reproai",
      icon: "Robbie",
      label: "Robbie",
      isActive: pathname === '/chat-with-reproai',
      visible: permission.can('robbie', 'view'),
    },
    {
      to: "/accounts",
      icon: "Building",
      label: "Accounts",
      isActive: pathname === '/accounts',
      visible: permission.can('accounts', 'view'),
    },
    {
      to: LEGACY_SCHEDULING_SETTINGS_PATH,
      icon: "Calendar",
      label: "Scheduling",
      isActive: pathname === LEGACY_SCHEDULING_SETTINGS_PATH,
      visible: showStandaloneScheduling,
    },
    {
      to: "/portal",
      icon: "Crown",
      label: "Exclusive Listings",
      isActive: pathname === '/portal' || pathname.startsWith('/exclusive-listings'),
      visible: permission.can('portal', 'view'),
    },
    {
      to: listingStudioHref(location, user?.role ?? role, user?.secondary_roles),
      external: listingStudioIsExternal(role, user?.secondary_roles),
      icon: "Sparkles",
      label: "Listing Studio",
      isActive: pathname === '/listing-studio' || pathname === '/listing-studio/manage' || pathname.startsWith('/listing-studio/manage/'),
      visible: showStandaloneListingStudio,
    },
    {
      to: "/marketing-studio",
      icon: "Megaphone",
      label: "Marketing Studio",
      isActive: pathname === '/marketing-studio' || pathname.startsWith('/marketing-studio/'),
      visible: role === 'client' && !isImpersonating && user?.isActive !== false,
    },
    {
      to: "/accounting",
      icon: "FileText",
      label: getAccountingLabel(),
      isActive: pathname === '/accounting',
      visible: permission.can('accounting', 'view'),
    },
    {
      to: canViewEmail ? '/messaging/email/inbox' : MESSAGING_SUPPORT_URL,
      icon: "Mail",
      label: "Emails",
      isActive: pathname.startsWith('/messaging/email'),
      visible: canViewEmail || permission.can('support', 'view'),
      badgeChannel: canViewEmail ? 'email' : undefined,
    },
    {
      to: '/messaging/sms',
      icon: "MessageSquare",
      label: "SMS",
      isActive: pathname === '/messaging/sms' || pathname.startsWith('/messaging/sms/'),
      visible: permission.can('messaging-sms', 'view'),
      badgeChannel: 'sms',
    },
    {
      to: '/calls',
      icon: "Phone",
      label: "Calls",
      isActive: pathname === '/calls' || pathname.startsWith('/calls/'),
      visible: permission.can('voice-calls', 'view'),
      badgeChannel: 'call',
    },
    {
      to: "/settings",
      icon: "Settings",
      label: "Settings",
      isActive: pathname === '/settings' || (role === 'photographer' && pathname === '/photographer-account'),
      visible: canViewSettings,
    },
    {
      to: "/cubicasa-scanning",
      icon: "Home",
      label: "Property Scan",
      isActive: pathname === '/cubicasa-scanning',
      visible: permission.can('cubicasa-scanning', 'view'),
    },
    {
      to: "/ai-editing",
      icon: "Sparkles",
      label: "AI Editing",
      isActive: pathname === '/ai-editing' || pathname.startsWith('/ai-editing'),
      visible: canViewAiEditing,
    },
    {
      to: OLD_DASHBOARD_URL,
      icon: "ExternalLink",
      label: "Old Dashboard",
      isActive: false,
      visible: canViewOldDashboard(role),
      external: true,
    },
  ];

  const filteredItems = menuItems.filter(item => item.visible);

  return {
    isMenuOpen,
    toggleMenu,
    closeMenu,
    handleLogout,
    filteredItems,
    // While permissions are still loading every `can()` is false, so an empty
    // list here means "unknown yet", not "this role has nothing". Consumers use
    // this to hold the navigation back instead of drawing an empty bar.
    isLoading: permission.isLoading,
  };
};
