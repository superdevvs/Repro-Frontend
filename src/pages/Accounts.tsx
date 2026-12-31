import { usePaginationScrollReset } from '@/hooks/usePaginationScrollReset';
import type { UserData } from '@/types/auth';
import { PageSearch } from '@/components/search/PageSearch';
import { pageSearchResults } from '@/components/search/pageSearchResults';
import { useContextualSearch } from '@/components/search/searchContext';
import { directoryRole, filterDirectoryAccounts, isActiveAccount } from '@/components/accounts/accountDirectoryFilters';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, getApiHeaders } from '@/services/api';
import { INSIGHT_ROLE_OPTIONS, INSIGHT_ROLE_VALUES, type InsightRole } from '@/components/accounts/accountInsightRoles';
import { EmptyState } from '@/components/ui/empty-state';
import { usePageLoading } from '@/hooks/use-page-loading';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { AccountCard } from "@/components/accounts/AccountCard";
import { AccountList } from "@/components/accounts/AccountList";
import { AccountsHeader } from "@/components/accounts/AccountsHeader";
import { AccountsSectionSelect, AccountsSectionTabs } from '@/components/accounts/AccountsSectionNavigation';
import { getNextAccountSort, sortAccounts, type AccountSort, type AccountSortKey } from '@/components/accounts/accountSorting';
import { UserProfileDialog } from '@/components/accounts/UserProfileDialog';
import { ResetPasswordDialog } from '@/components/accounts/ResetPasswordDialog';
import { RoleChangeDialog } from '@/components/accounts/RoleChangeDialog';
import { AccountStatusControls, type AccountStatus } from '@/components/accounts/AccountStatusControls';
import { AccountTypeConverter, roleLabel } from '@/components/accounts/AccountTypeConverter';
import { NotificationSettingsDialog } from '@/components/accounts/NotificationSettingsDialog';
import { LinkClientBrandingDialog } from '@/components/accounts/LinkClientBrandingDialog';
import { PermissionsManager, PermissionsModeTabs, type PermissionsManagerMode } from '@/components/accounts/PermissionsManager';
import { AccountLinkingManager } from '@/components/accounts/AccountLinkingManager';
import { ImportAccountsDialog } from '@/components/accounts/ImportAccountsDialog';
import { AccountsStatsCards } from '@/components/accounts/AccountsStatsCards';
import { AccountsPagination } from '@/components/accounts/AccountsPagination';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { Role } from '@/components/auth/AuthProvider';
import { useToast } from "@/hooks/use-toast";
import { useListedUserAddressReview } from "@/hooks/usePhotographerAddressReview";
import { useAuth } from "@/components/auth/AuthProvider";
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '@/components/ui/alert-dialog';
import { UsersIcon, PlusCircle, Search } from 'lucide-react';

import { Input } from '@/components/ui/input';
import { ClientDetails } from '@/components/clients/ClientDetails';
import { ClientForm } from '@/components/clients/ClientForm';
import type { Client } from '@/types/clients';
import { useClientActions } from '@/hooks/useClientActions';
import { useShoots } from '@/context/shootsContextState';
import { ShootData } from '@/types/shoots';
import { API_BASE_URL } from '@/config/env';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { InteractionCloud, type InteractionCloudAccount } from '@/components/accounts/InteractionCloud';
import { DeletedAccountsPanel } from '@/components/accounts/DeletedAccountsPanel';
import { InactiveClientsPanel } from '@/components/accounts/InactiveClientsPanel';
import { endOfMonth, isWithinInterval, startOfMonth } from 'date-fns';
import { HorizontalLoader } from '@/components/ui/horizontal-loader';
import { usePermission } from '@/hooks/usePermission';
import { useResendVerificationEmail } from '@/hooks/useResendVerificationEmail';
import { useAccountImpersonation } from '@/hooks/useAccountImpersonation';
import { canImpersonateAccount } from '@/utils/impersonation';

type UserType = UserData & {
  role: Role;
  accountRep?: string;
  directory_rep_name?: string | null;
  lastShootDate?: string;
  created_by_name?: string;
  createdBy?: string;
  account_rep_id?: string | number;
  rep_id?: string | number;
  created_by_id?: string | number;
  [key: string]: unknown;
};

type DirectoryPage = {
  users: UserType[];
  meta: {
    total: number;
    last_page: number;
    role_counts?: Record<string, number>;
    representatives?: string[];
  };
};
const NO_ACCOUNTS: UserType[] = [];
const AccountForm = React.lazy(() => import('@/components/accounts/AccountForm').then(module => ({ default: module.AccountForm })));

export default function Accounts() {
  const [searchParams, setSearchParams] = useSearchParams();
  const filterRole = directoryRole(searchParams.get('role'));
  const activeOnly = searchParams.get('status') === 'active';
  const searchParam = searchParams.get('search') ?? '';
  const [searchQuery, setSearchQuery] = useState(searchParam);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'grid' : 'list'
  );
  const [repFilter, setRepFilter] = useState<'all' | 'unassigned' | string>('all');
  const [accountSort, setAccountSort] = useState<AccountSort>(null);
  const { toast } = useToast();
  const { user: currentUser, role: currentUserRole, logout, isImpersonating, originalUser } = useAuth();
  const handleImpersonate = useAccountImpersonation();
  const { can } = usePermission();
  const [isNewAccountOpen, setIsNewAccountOpen] = useState(false);
  const [showInteractionCloud, setShowInteractionCloud] = useState(true);
  const [activeInsightsRole, setActiveInsightsRole] = useState<InsightRole>('client');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(16);
  const [activeTab, setActiveTab] = useState('accounts');

  const [editUserDialogOpen, setEditUserDialogOpen] = useState(false);
  const [roleChangeDialogOpen, setRoleChangeDialogOpen] = useState(false);
  const [accountStatusDialogOpen, setAccountStatusDialogOpen] = useState(false);
  const [accountTypeConverterOpen, setAccountTypeConverterOpen] = useState(false);
  const [resetPasswordDialogOpen, setResetPasswordDialogOpen] = useState(false);
  const [notificationSettingsDialogOpen, setNotificationSettingsDialogOpen] = useState(false);
  const [linkClientBrandingDialogOpen, setLinkClientBrandingDialogOpen] = useState(false);
  const [userProfileDialogOpen, setUserProfileDialogOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UserType | null>(null);
  const { resendForAccount, resendingUserId, resendFeedback } = useResendVerificationEmail();
  const [userPendingDelete, setUserPendingDelete] = useState<UserType | null>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isDeletingUser, setIsDeletingUser] = useState(false);
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false);

  const [clientsData, setClientsData] = useState<Client[]>([]);

  const {
    selectedClient,
    clientDetailsOpen,
    setClientDetailsOpen,
    clientFormOpen,
    setClientFormOpen,
    clientFormData,
    setClientFormData,
    isEditing,
    showUploadOptions,
    setShowUploadOptions,
    handleClientSelect,
    handleAddClient,
    handleEditClient,
    handleClientFormSubmit,
    handleDeleteClient,
    handleBookShoot,
    handleClientPortal
  } = useClientActions({
    clientsData,
    setClientsData
  });

  const { shoots, isInitialLoading: shootsLoading, ensureShootsHydrated } = useShoots();
  const navigate = useNavigate();
  const updateFilters = (role: Role | 'all', onlyActive: boolean, clearSearch = false) => {
    const next = new URLSearchParams(searchParams);
    if (role === 'all') next.delete('role');
    else next.set('role', role);
    if (onlyActive) next.set('status', 'active');
    else next.delete('status');
    if (clearSearch) next.delete('search');
    setCurrentPage(1);
    setSearchParams(next, { replace: true });
  };
  const setFilterRole = (role: Role | 'all') => updateFilters(role, activeOnly);
  const hasFilters = activeOnly || searchQuery || filterRole !== 'all' || repFilter !== 'all';
  const clearFilters = () => {
    setSearchQuery('');
    setRepFilter('all');
    updateFilters('all', false, true);
  };
  const contextualSearch = useContextualSearch();
  const queryClient = useQueryClient();
  const identity = contextualSearch?.identity
    ?? `${currentUser?.id ?? 'anonymous'}:${currentUserRole}:${isImpersonating ? originalUser?.id : ''}`;
  const useServerSearch = activeTab === 'accounts' && (!accountSort || accountSort.key === 'name');
  const useLegacyDirectory = activeTab === 'insights' || (activeTab === 'accounts' && !useServerSearch);
  const needsShootSummaries = activeTab === 'insights' || (activeTab === 'accounts' && accountSort?.key === 'lastShootDate');
  useEffect(() => {
    if (needsShootSummaries) ensureShootsHydrated();
  }, [ensureShootsHydrated, needsShootSummaries]);
  const legacyKey = React.useMemo(() => ['account-directory-full', identity], [identity]);
  const legacyDirectory = useQuery({
    queryKey: legacyKey,
    queryFn: async ({ signal }) => (await apiClient.get<{ users: UserType[] }>('/admin/users', {
      params: { light: true, include_shoot_activity: true }, signal,
    })).data.users,
    enabled: !!currentUser?.id && useLegacyDirectory,
    staleTime: 30_000,
  });
  const users = legacyDirectory.data ?? NO_ACCOUNTS;
  const setUsers = useCallback((update: React.SetStateAction<UserType[]>) => {
    queryClient.setQueryData<UserType[]>(legacyKey, previous => {
      if (!previous) return undefined;
      return typeof update === 'function' ? update(previous) : update;
    });
    void queryClient.invalidateQueries({ queryKey: ['account-directory-search', identity] });
  }, [identity, legacyKey, queryClient]);
  const [debouncedAccountQuery, setDebouncedAccountQuery] = useState(searchQuery.trim());
  useEffect(() => { const timer = setTimeout(() => setDebouncedAccountQuery(searchQuery.trim()), 250); return () => clearTimeout(timer); }, [searchQuery]);
  const accountSearch = useQuery({
    queryKey: ['account-directory-search', identity, debouncedAccountQuery, filterRole, repFilter, activeOnly, accountSort, currentPage, itemsPerPage],
    queryFn: async ({ signal }) => (await apiClient.get<DirectoryPage>('/admin/users/search', {
      params: { search: debouncedAccountQuery, role: filterRole, rep: repFilter, status: activeOnly ? 'active' : undefined, page: currentPage, per_page: itemsPerPage, sort: accountSort?.key ?? 'default', direction: accountSort?.direction, include_directory_meta: true }, signal,
    })).data,
    enabled: !!currentUser?.id && useServerSearch && debouncedAccountQuery === searchQuery.trim(),
    staleTime: 30_000, retry: false,
  });
  const loading = (useLegacyDirectory && legacyDirectory.isPending) || (needsShootSummaries && shootsLoading);
  usePageLoading(loading);
  const accountParam = searchParams.get('account');
  const linkedAccount = useQuery({
    queryKey: ['account-search-detail', identity, accountParam],
    queryFn: async ({ signal }) => (await apiClient.get<{ user: UserType }>(`/admin/users/${encodeURIComponent(accountParam!)}`, { signal })).data.user,
    enabled: !!accountParam && can('accounts', 'view'), retry: false,
  });
  useEffect(() => { if (linkedAccount.data && accountParam) { setSelectedUser(linkedAccount.data); setUserProfileDialogOpen(true); } }, [linkedAccount.data, accountParam]);
  const sessionExpiredRef = useRef(false);
  // Deep link from the account menu: /accounts?tab=permissions&permissionsUser=<id>
  const permissionsUserParam = searchParams.get('permissionsUser');
  const [permissionsMode, setPermissionsMode] = useState<PermissionsManagerMode>(
    permissionsUserParam ? 'users' : 'roles',
  );

  useEffect(() => {
    if (permissionsUserParam) {
      setPermissionsMode('users');
    }
  }, [permissionsUserParam]);

  useEffect(() => {
    sessionExpiredRef.current = false;
  }, [currentUser?.id]);

  useEffect(() => setSearchQuery(searchParam), [searchParam]);
  const tabParam = searchParams.get('tab');
  useEffect(() => {
    if (tabParam && ['accounts', 'permissions', 'linking', 'inactive'].includes(tabParam)) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  const handleSessionExpired = useCallback(
    (description?: string) => {
      if (sessionExpiredRef.current) return;
      // Don't show session expired if user is not authenticated (first visit)
      if (!currentUser) return;
      sessionExpiredRef.current = true;
      toast({
        title: "Session expired",
        description: description || "Please log in again to continue.",
        variant: "destructive",
      });
      logout();
      navigate('/login', { replace: true });
    },
    [logout, navigate, toast, currentUser],
  );
  const { reviewingAddressUserId, reviewAddressChange } = useListedUserAddressReview<UserType>({ onSessionExpired: handleSessionExpired, setUsers, setSelectedUser });
  useEffect(() => {
    setSelectedUser(null);
    setUserProfileDialogOpen(false);
    setClientsData([]);
  }, [identity]);

  const getAccountRepInfo = useCallback((user: UserType, directory = users) => {
    if (user.directory_rep_name !== undefined) {
      return user.directory_rep_name ? { name: user.directory_rep_name } : undefined;
    }
    const metadata = user.metadata || {};
    const explicitRepId = metadata.accountRepId || metadata.account_rep_id || metadata.repId || metadata.rep_id || user.account_rep_id || user.rep_id;
    const createdById = user.created_by_id;
    const rawRepId = explicitRepId || createdById;
    const repUser = rawRepId ? directory.find((candidate) => String(candidate.id) === String(rawRepId)) : undefined;
    const hasExplicitRepAssignment = Boolean(explicitRepId);
    
    // Check if the potential rep is a superadmin - if so, don't show them as rep
    const isRepUserSuperAdmin = repUser && repUser.role === 'superadmin';
    
    // Get potential rep names from various sources - check by ID first, then by name
    const createdByUserById = createdById ? directory.find(u => String(u.id) === String(createdById)) : undefined;
    const createdByUserByName = user.created_by_name ? directory.find(u => u.name === user.created_by_name) : undefined;
    const createdByUser = createdByUserById || createdByUserByName;
    const isCreatedBySuperAdmin = createdByUser && createdByUser.role === 'superadmin';
    
    const inferredName =
      // Prefer explicit accountRep metadata if present
      metadata.accountRep ||
      metadata.account_rep ||
      metadata.rep ||
      user.accountRep ||
      (repUser && (!isRepUserSuperAdmin || hasExplicitRepAssignment) ? repUser.name : undefined) ||
      // Fall back to backend "created by" fields, but ONLY if they're not superadmins
      // Prefer the user found by ID (more reliable)
      (createdByUserById && !isCreatedBySuperAdmin ? createdByUserById.name : undefined) ||
      (user.created_by_name && !isCreatedBySuperAdmin ? user.created_by_name : undefined) ||
      (user.createdBy && !isCreatedBySuperAdmin ? user.createdBy : undefined) ||
      // Then check any other legacy / helper fields
      // Use rep user name only if they're not a superadmin
      undefined;

    if (!rawRepId && !inferredName) {
      return undefined;
    }

    return {
      id: rawRepId ? String(rawRepId) : createdById ? String(createdById) : repUser ? String(repUser.id) : undefined,
      name: inferredName,
    };
  }, [users]);

  const getAccountRep = useCallback(
    (user: UserType) => getAccountRepInfo(user)?.name,
    [getAccountRepInfo],
  );

  // Build rep options from recorded account reps / creators (e.g. "User Account Created By")
  // so that the Rep filter reflects whoever actually owns or created the account.
  const repOptions = React.useMemo(() => {
    if (useServerSearch) return (accountSearch.data?.meta.representatives ?? []).map(label => ({ value: label.toLowerCase(), label }));
    const map = new Map<string, string>();

    users.forEach((user) => {
      const info = getAccountRepInfo(user);
      if (!info?.name) return;

      const key = info.name.trim().toLowerCase();
      if (!key) return;

      if (!map.has(key)) {
        map.set(key, info.name.trim());
      }
    });

    return Array.from(map.entries()).map(([value, label]) => ({
      value,
      label,
    }));
  }, [users, getAccountRepInfo, useServerSearch, accountSearch.data]);

  // Calculate role stats for AccountsStatsCards
  const roleStats = React.useMemo(() => {
    const stats = {
      total: 0,
      superadmin: 0,
      admin: 0,
      editing_manager: 0,
      photographer: 0,
      editor: 0,
      client: 0,
      salesRep: 0,
    };
    if (useServerSearch) {
      const counts = accountSearch.data?.meta.role_counts ?? {};
      for (const key of Object.keys(stats) as Array<keyof typeof stats>) {
        if (key !== 'total') stats[key] = counts[key] ?? 0;
      }
      stats.total = Object.values(counts).reduce((sum, count) => sum + count, 0);
      return stats;
    }
    users.forEach((user) => {
      if (activeOnly && !isActiveAccount(user)) return;
      stats.total++;
      const role = user.role as keyof typeof stats;
      if (role in stats && role !== 'total') {
        stats[role]++;
      }
    });
    return stats;
  }, [users, useServerSearch, accountSearch.data, activeOnly]);

  const filterDirectory = useCallback((directory: UserType[]) => filterDirectoryAccounts(
    directory, { role: filterRole, search: searchQuery, rep: repFilter, activeOnly }, getAccountRepInfo,
  ), [filterRole, searchQuery, repFilter, activeOnly, getAccountRepInfo]);
  const filteredUsers = React.useMemo(() => filterDirectory(users), [filterDirectory, users]);

  // Sort the complete filtered collection before slicing it into pages.
  const accountTotal = useServerSearch ? accountSearch.data?.meta.total ?? 0 : filteredUsers.length;
  const totalPages = Math.ceil(accountTotal / itemsPerPage);

  const handleSortChange = useCallback((sort: AccountSort) => {
    setAccountSort(sort);
    setCurrentPage(1);
  }, []);

  const handleColumnSort = useCallback((key: AccountSortKey) => {
    setAccountSort(current => getNextAccountSort(current, key));
    setCurrentPage(1);
  }, []);

  // Reset to page 1 when filters change
  React.useEffect(() => {
    setCurrentPage(1);
  }, [filterRole, searchQuery, repFilter, activeOnly]);

  const normalize = (value?: string | null) => value ? value.trim().toLowerCase() : "";

  const isCompletedShoot = (shoot: ShootData) => {
    const status = shoot.status?.toLowerCase();
    return Boolean(shoot.completedDate) || status === 'completed' || status === 'delivered' || status === 'finalized';
  };

  const shouldComputeShootSummaries = needsShootSummaries;

  const userShootSummaryById = React.useMemo(() => {
    if (!shouldComputeShootSummaries || users.length === 0 || shoots.length === 0) {
      return new Map();
    }
    const clientShootsByKey = new Map<string, ShootData[]>();
    const photographerShootsByKey = new Map<string, ShootData[]>();
    const editorShootsByKey = new Map<string, ShootData[]>();
    const createdByShootsByKey = new Map<string, ShootData[]>();

    const pushToMap = (map: Map<string, ShootData[]>, key: string, shoot: ShootData) => {
      if (!key) return;
      const existing = map.get(key);
      if (existing) {
        existing.push(shoot);
      } else {
        map.set(key, [shoot]);
      }
    };

    shoots.forEach((shoot) => {
      pushToMap(clientShootsByKey, normalize(shoot.client?.email), shoot);
      pushToMap(clientShootsByKey, normalize(shoot.client?.name), shoot);
      pushToMap(photographerShootsByKey, normalize(shoot.photographer?.name), shoot);
      pushToMap(editorShootsByKey, normalize(shoot.editor?.name), shoot);
      pushToMap(createdByShootsByKey, normalize(shoot.createdBy), shoot);
    });

    const getUniqueShoots = (list: ShootData[]) =>
      Array.from(new Map(list.map((shoot) => [String(shoot.id), shoot])).values());

    const summaryById = new Map<string, { shoots: ShootData[]; lastShootDate?: string }>();

    users.forEach((user) => {
      const normalizedEmail = normalize(user.email);
      const normalizedName = normalize(user.name);

      let candidateShoots: ShootData[] = [];
      if (user.role === 'client') {
        candidateShoots = [
          ...(clientShootsByKey.get(normalizedEmail) ?? []),
          ...(clientShootsByKey.get(normalizedName) ?? []),
        ];
      } else if (user.role === 'photographer') {
        candidateShoots = photographerShootsByKey.get(normalizedName) ?? [];
      } else if (user.role === 'editor') {
        candidateShoots = editorShootsByKey.get(normalizedName) ?? [];
      } else {
        candidateShoots = [
          ...(createdByShootsByKey.get(normalizedEmail) ?? []),
          ...(createdByShootsByKey.get(normalizedName) ?? []),
        ];
      }

      const uniqueShoots = getUniqueShoots(candidateShoots);

      let lastShootDate = user.lastShootDate;
      let latestTimestamp = -Infinity;
      uniqueShoots.forEach((shoot) => {
        const dateValue = shoot.completedDate || shoot.scheduledDate;
        if (!dateValue) return;
        const parsed = new Date(dateValue).getTime();
        if (Number.isNaN(parsed)) return;
        if (parsed > latestTimestamp) {
          latestTimestamp = parsed;
          lastShootDate = dateValue;
        }
      });

      summaryById.set(String(user.id), { shoots: uniqueShoots, lastShootDate });
    });

    return summaryById;
  }, [users, shoots, shouldComputeShootSummaries]);

  const getShootSummaryForUser = useCallback(
    (user: UserType) => userShootSummaryById.get(String(user.id)),
    [userShootSummaryById],
  );

  const getShootsForUser = useCallback(
    (user: UserType) => getShootSummaryForUser(user)?.shoots ?? [],
    [getShootSummaryForUser],
  );

  const getLastShootDateForUser = useCallback(
    (user: UserType) => getShootSummaryForUser(user)?.lastShootDate ?? user.lastShootDate,
    [getShootSummaryForUser],
  );

  const sortedUsers = React.useMemo(() => sortAccounts(
    filteredUsers.map((user) => ({
      ...user,
      accountRep: getAccountRep(user) || 'Unassigned',
      lastShootDate: getLastShootDateForUser(user),
    })),
    accountSort,
  ), [filteredUsers, getAccountRep, getLastShootDateForUser, accountSort]);

  const accountListUsers = React.useMemo(() => useServerSearch ? accountSearch.data?.users.map(user => ({
    ...user, accountRep: getAccountRep(user) || 'Unassigned',
  })) ?? [] : sortedUsers.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage,
  ), [useServerSearch, accountSearch.data, sortedUsers, currentPage, itemsPerPage, getAccountRep]);

  const insightAccountsByRole = React.useMemo<Record<InsightRole, InteractionCloudAccount[]>>(() => {
    const buckets: Record<InsightRole, InteractionCloudAccount[]> = {
      client: [],
      photographer: [],
      editor: [],
      salesRep: [],
    };

    if (!users.length || !shouldComputeShootSummaries) return buckets;

    const monthWindow = {
      start: startOfMonth(new Date()),
      end: endOfMonth(new Date()),
    };

    const isWithinMonth = (shoot: ShootData) => {
      const referenceDate = shoot.completedDate || shoot.scheduledDate;
      if (!referenceDate) return false;
      const parsed = new Date(referenceDate);
      if (Number.isNaN(parsed.getTime())) return false;
      return isWithinInterval(parsed, monthWindow);
    };

    users.forEach((user) => {
      const role = user.role as InsightRole;
      if (!INSIGHT_ROLE_VALUES.includes(role)) return;

      const userShoots = getShootsForUser(user).filter(isWithinMonth);
      if (!userShoots.length) return;

      const completedShoots = userShoots.filter(isCompletedShoot);
      const deliveredImages = completedShoots.reduce((sum, shoot) => {
        const deliveredCount =
          shoot.media?.images?.length ??
          shoot.media?.photos?.length ??
          0;
        return sum + deliveredCount;
      }, 0);

      const account: InteractionCloudAccount = {
        id: String(user.id),
        name: user.name,
        company: user.company,
        avatar: user.avatar,
        totalShoots: userShoots.length,
        deliveredShoots: completedShoots.length,
        deliveredImages,
        role: user.role,
      };

      buckets[role].push(account);
    });

    INSIGHT_ROLE_VALUES.forEach((role) => {
      buckets[role] = buckets[role]
        .sort((a, b) => {
          if (role === 'client' && b.deliveredImages !== a.deliveredImages) {
            return b.deliveredImages - a.deliveredImages;
          }
          return b.totalShoots - a.totalShoots;
        });
    });

    return buckets;
  }, [users, getShootsForUser, shouldComputeShootSummaries]);

  const activeInsightAccounts = insightAccountsByRole[activeInsightsRole] || [];
  const activeInsightMeta = INSIGHT_ROLE_OPTIONS.find((option) => option.value === activeInsightsRole);

  const handleUpdateUser = (data) => {
    if (!selectedUser) return;

    // Update state locally - include created_by fields for proper display
    setUsers((prev) =>
      prev.map((u) => {
        if (u.id === selectedUser.id) {
          return {
            ...u,
            ...data,
            // Ensure created_by fields are properly merged
            created_by_name: data.created_by_name || data.createdBy || u.created_by_name,
            createdBy: data.created_by_name || data.createdBy || u.createdBy,
            created_by_id: data.created_by_id || u.created_by_id,
          };
        }
        return u;
      })
    );

    // Close dialog
    setEditUserDialogOpen(false);

    toast({
      title: "User updated",
      description: `${data.name}'s account has been updated successfully.`,
    });
  };


  const handleAddAccount = () => {
    setIsNewAccountOpen(true);
  };

  const handleNewAccount = (created: Parameters<NonNullable<React.ComponentProps<typeof AccountForm>['onSubmit']>>[0]) => {
    // AccountForm already created on server and passes created shape with id
    const newUser: UserType = {
      id: String(created.id),
      name: created.name,
      email: created.email,
      role: created.role,
      avatar: created.avatar || '/placeholder.svg',
      phone: created.phone || undefined,
      office_phone: created.office_phone || created.officePhone || undefined,
      show_office_phone_on_tour: created.show_office_phone_on_tour ?? created.showOfficePhoneOnTour,
      company: created.company || undefined,
      created_by_name: created.created_by_name || created.createdBy || undefined,
      createdBy: created.created_by_name || created.createdBy || undefined,
      metadata: created.metadata || {},
    };
    setUsers(prev => [newUser, ...prev]);
  };

  const handleExport = async (format: 'csv' | 'print' | 'copy' = 'csv') => {
    const printWindow = format === 'print' ? window.open('', '_blank') : null;
    let exportUsers: UserType[];
    try {
      const { data } = await apiClient.get<{ users: UserType[] }>('/admin/users', {
        params: { light: true, include_shoot_activity: true },
      });
      exportUsers = activeOnly ? filterDirectory(data.users) : data.users;
    } catch {
      printWindow?.close();
      toast({ title: 'Export failed', description: 'Could not load accounts for export.', variant: 'destructive' });
      return;
    }
    if (!exportUsers.length) {
      printWindow?.close();
      toast({
        title: "No users to export",
        description: activeOnly ? "No active accounts match your filters." : "Please add users before exporting.",
      });
      return;
    }

    const headers = [
      "ID",
      "Name",
      "Email",
      "Role",
      "Phone",
      "Company",
      "Number of Shoots",
      "Account Type",
      "Last Login",
      "Active",
    ];

    const rows = exportUsers.map((user) => {
      return [
        user.id,
        user.name,
        user.email,
        user.role,
        user.phone || "",
        user.company || "",
        String(user.totalShoots ?? 0),
        user.role,
        user.lastLogin || "",
        isActiveAccount(user) ? "Yes" : "No",
      ];
    });

    if (format === 'print') {
      if (printWindow) {
        const escapeText = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, character =>
          ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] ?? character);
        const tableHtml = `
          <html>
            <head>
              <title>Accounts Export</title>
              <style>
                body { font-family: Arial, sans-serif; padding: 20px; }
                table { border-collapse: collapse; width: 100%; }
                th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
                th { background-color: #f2f2f2; font-weight: bold; }
                @media print { body { margin: 0; } }
              </style>
            </head>
            <body>
              <h1>Accounts Export</h1>
              <p>Generated: ${new Date().toLocaleString()}</p>
              <table>
                <thead>
                  <tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr>
                </thead>
                <tbody>
                  ${rows.map(row => `<tr>${row.map(cell => `<td>${escapeText(cell)}</td>`).join('')}</tr>`).join('')}
                </tbody>
              </table>
            </body>
          </html>
        `;
        printWindow.document.write(tableHtml);
        printWindow.document.close();
        printWindow.print();
        toast({
          title: "Print",
          description: "Print dialog opened.",
        });
        return;
      }
    }

    if (format === 'copy') {
      // Copy to clipboard
      const csvContent = [headers, ...rows]
        .map((row) =>
          row
            .map((cell) =>
              typeof cell === "string" && cell.includes(",")
                ? `"${cell.replace(/"/g, '""')}"`
                : cell ?? ""
            )
            .join("\t")
        )
        .join("\n");
      
      navigator.clipboard.writeText(csvContent).then(() => {
        toast({
          title: "Copied",
          description: "Account data copied to clipboard.",
        });
      }).catch(() => {
        toast({
          title: "Copy failed",
          description: "Failed to copy to clipboard.",
          variant: "destructive",
        });
      });
      return;
    }

    // CSV export (default)
    const csvContent = [headers, ...rows]
      .map((row) =>
        row
          .map((cell) =>
            typeof cell === "string" && cell.includes(",")
              ? `"${cell.replace(/"/g, '""')}"`
              : cell ?? ""
          )
          .join(",")
      )
      .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute(
      "download",
      `accounts-export-${new Date().toISOString().split("T")[0]}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    toast({
      title: "Export started",
      description: "A CSV file with account data has been downloaded.",
    });
  };

  const handleEditUser = (user) => {
    setSelectedUser(user);
    setEditUserDialogOpen(true);
  };

  const handleAssignRep = (user) => {
    setSelectedUser(user);
    setEditUserDialogOpen(true);
  };

  const handleChangeRole = (user) => {
    setSelectedUser(user);
    setRoleChangeDialogOpen(true);
  };

  const handleManageAccountStatus = (user) => {
    setSelectedUser(user);
    setAccountStatusDialogOpen(true);
  };

  const handleAccountStatusChanged = (userId: string, status: AccountStatus) => {
    // A deleted account is soft-deleted server-side and excluded from the directory,
    // so drop it from the list immediately rather than leaving a stale "deleted" row
    // lingering in the UI cache (QA #15a).
    if (status === 'deleted') {
      setUsers((prev) => prev.filter((u) => u.id !== userId));
      setSelectedUser((current) => (current?.id === userId ? null : current));
      return;
    }

    setUsers((prev) =>
      prev.map((u) =>
        u.id === userId
          ? { ...u, account_status: status, isActive: status === 'active', locked_at: status === 'active' ? null : u.locked_at }
          : u
      )
    );
    setSelectedUser((current) =>
      current?.id === userId
        ? { ...current, account_status: status, isActive: status === 'active', locked_at: status === 'active' ? null : current.locked_at }
        : current
    );
  };

  const handleConvertType = (user) => {
    setSelectedUser(user);
    setAccountTypeConverterOpen(true);
  };

  const handleAccountTypeConverted = (userId: string, newType: Role) => {
    setUsers(users.map(u => (u.id === userId ? { ...u, role: newType } : u)));
    toast({
      title: 'Account type converted',
      description: `User account type changed to ${roleLabel(newType)}.`,
    });
  };

  const handleResetPassword = (user) => {
    setSelectedUser(user);
    setResetPasswordDialogOpen(true);
  };

  const handleManageNotifications = (user) => {
    setSelectedUser(user);
    setNotificationSettingsDialogOpen(true);
  };

  const handleLinkClientBranding = (user) => {
    setSelectedUser(user);
    setLinkClientBrandingDialogOpen(true);
  };

  const handleViewProfile = (user) => {
    setSelectedUser(user);
    setUserProfileDialogOpen(true);
  };

  const handleManagePermissions = (user: { id: string | number }) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.set('tab', 'permissions');
      next.set('permissionsUser', String(user.id));
      return next;
    });
  };

  const handleUpdateRoles = async (userId: string, roles: Role[]) => {
    const primaryRole = roles[0];
    const secondaryRoles = roles.slice(1);
    try {
      const token = localStorage.getItem('authToken') || localStorage.getItem('token');
      if (!token) {
        handleSessionExpired();
        return false;
      }
      const res = await fetch(`${API_BASE_URL}/api/admin/users/${userId}/role`, {
        method: 'PATCH',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ 
          role: primaryRole,
          secondary_roles: secondaryRoles 
        })
      });
      if (res.status === 401 || res.status === 419) {
        handleSessionExpired();
        return false;
      }
      if (!res.ok) {
        const t = await res.text();
        throw new Error(t || 'Failed to change roles');
      }
      const data = await res.json();
      if (!data.changed) {
        toast({ title: 'No change', description: 'Roles were not changed. Try again.', variant: 'destructive' });
        return false;
      }
      setUsers(users.map(u => (u.id === userId ? { ...u, role: primaryRole, secondaryRoles } : u)));
      const roleText = secondaryRoles.length > 0 
        ? `${primaryRole} + ${secondaryRoles.join(', ')}`
        : primaryRole;
      toast({ title: 'Roles updated', description: `User roles updated to ${roleText}.` });
      return true;
    } catch (e: unknown) {
      console.error('Role change failed', e);
      if (sessionExpiredRef.current) {
        return false;
      }
      toast({
        title: 'Failed to change roles',
        description: e instanceof Error ? e.message : 'Try again.',
        variant: 'destructive',
      });
      return false;
    }
  };

  const handleUpdateNotifications = async (userId: string, settings: { notificationEmail: boolean }) => {
    try {
      const token = localStorage.getItem('authToken') || localStorage.getItem('token');
      if (!token) {
        handleSessionExpired();
        return false;
      }

      const response = await fetch(`${API_BASE_URL}/api/admin/users/${encodeURIComponent(userId)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ preferences: settings }),
      });

      if (response.status === 401 || response.status === 419) {
        handleSessionExpired();
        return false;
      }

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.message || 'Failed to update notification preferences.');
      }

      const updatedUser = payload.user as UserType;
      setUsers((currentUsers) => currentUsers.map((account) => account.id === userId ? updatedUser : account));
      setSelectedUser((currentUser) => currentUser?.id === userId ? updatedUser : currentUser);
      toast({
        title: "Notification preferences updated",
        description: "Internal message email delivery has been saved.",
      });
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to update notification preferences.';
      toast({ title: 'Could not save preferences', description: message, variant: 'destructive' });
      throw error;
    }
  };

  const handleUpdateClientBranding = (userId: string, data) => {
    toast({
      title: "Client branding updated",
      description: "Client associations and branding settings have been saved.",
    });
  };

  const handleSendResetLink = async (userId: string, email: string) => {
    try {
      const token = localStorage.getItem('authToken') || localStorage.getItem('token');
      if (!token) {
        handleSessionExpired();
        return false;
      }

      const response = await fetch(`${API_BASE_URL}/api/admin/users/${userId}/send-reset-link`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
      });

      if (response.status === 401) {
        handleSessionExpired();
        return false;
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || 'Failed to send reset link');
      }

      toast({
        title: "Reset link sent",
        description: `Password reset link has been sent to ${email}.`,
      });
      return true;
    } catch (error) {
      console.error('Error sending reset link:', error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to send reset link",
        variant: "destructive",
      });
      return false;
    }
  };

  const handleResendVerification = async (user: UserType) => {
    const result = await resendForAccount(user);
    if (result.message.includes('sign in again')) {
      handleSessionExpired();
      return result;
    }
    if (result.ok && result.user) {
      const refreshedUser = result.user as UserType;
      setUsers((previousUsers) => previousUsers.map((entry) => (
        entry.id === user.id ? { ...entry, ...refreshedUser } : entry
      )));
      setSelectedUser((currentSelectedUser) => (
        currentSelectedUser?.id === user.id ? { ...currentSelectedUser, ...refreshedUser } : currentSelectedUser
      ));
    }
    return result;
  };

  const handleUpdatePassword = async (userId: string, password: string) => {
    try {
      const token = localStorage.getItem('authToken') || localStorage.getItem('token');
      if (!token) {
        handleSessionExpired();
        return false;
      }

      const response = await fetch(`${API_BASE_URL}/api/admin/users/${userId}/password`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ password }),
      });

      if (response.status === 401) {
        handleSessionExpired();
        return false;
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || 'Failed to update password');
      }

      toast({
        title: "Password updated",
        description: "The user's password has been changed successfully.",
      });
      return true;
    } catch (error) {
      console.error('Error updating password:', error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to update password",
        variant: "destructive",
      });
      return false;
    }
  };

  const requestDeleteUser = (user: UserType) => {
    setUserPendingDelete(user);
    setIsDeleteDialogOpen(true);
  };

  const handleDeleteUser = async () => {
    if (!userPendingDelete) return;

    try {
      setIsDeletingUser(true);
      const token = localStorage.getItem('authToken') || localStorage.getItem('token');
      if (!token) {
        handleSessionExpired();
        return;
      }

      const res = await fetch(`${API_BASE_URL}/api/admin/users/${userPendingDelete.id}`, {
        method: 'DELETE',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      if (res.status === 401 || res.status === 419) {
        handleSessionExpired();
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.message || 'Failed to delete account');
      }

      setUsers((prev) => prev.filter((u) => u.id !== userPendingDelete.id));

      if (selectedUser && selectedUser.id === userPendingDelete.id) {
        setSelectedUser(null);
        setEditUserDialogOpen(false);
        setUserProfileDialogOpen(false);
        setRoleChangeDialogOpen(false);
        setAccountTypeConverterOpen(false);
        setResetPasswordDialogOpen(false);
        setNotificationSettingsDialogOpen(false);
        setLinkClientBrandingDialogOpen(false);
      }

      toast({
        title: "Account deleted",
        description: `${userPendingDelete.name}'s account has been removed.`,
      });
    } catch (error: unknown) {
      if (sessionExpiredRef.current) return;
      console.error('Delete user failed', error);
      toast({
        title: "Delete failed",
        description: error instanceof Error ? error.message : 'Unable to delete this account.',
        variant: "destructive",
      });
    } finally {
      setIsDeletingUser(false);
      setIsDeleteDialogOpen(false);
      setUserPendingDelete(null);
    }
  };



  // Determine which tabs to show based on user role
  const isSuperAdmin = currentUserRole === 'superadmin';
  const isSalesRep = currentUserRole === 'salesRep';
  const isAdminOrSuperAdmin = currentUserRole === 'admin' || currentUserRole === 'superadmin';
  const canUseTopLevelTabs = isAdminOrSuperAdmin || isSalesRep;
  const showPermissionsTab = isAdminOrSuperAdmin && can('permissions-manager', 'view');
  const showLinkingTab = can('account-linking', 'view');
  // Single "Inactive" tab combines deleted accounts (restore, admin-only) + the inactive
  // clients report (admin + rep). The tab shows for admins/superadmins and sales reps.
  const showInactiveTab = isAdminOrSuperAdmin || isSalesRep;
  const showDeletedAccounts = isAdminOrSuperAdmin;

  const getClientMenuHandlers = (user: UserType) => {
    if (user.role !== 'client') return undefined;
    const client = clientsData.find(
      (c) => c.id === String(user.id) || c.email === user.email
    ) ?? {
      id: String(user.id), name: user.name, email: user.email, company: user.company,
      phone: user.phone, address: user.address || '', status: 'active' as const,
      shootsCount: user.totalShoots ?? 0, lastActivity: user.lastShootDate || '',
    };
    return {
      onBookShoot: (e: React.MouseEvent) => handleBookShoot(client, e),
      onClientPortal: (e: React.MouseEvent) => handleClientPortal(client, e),
      onDelete: (e: React.MouseEvent) => handleDeleteClient(client, e),
    };
  };

  const selectedUserAccountRep = selectedUser ? (getAccountRep(selectedUser) || 'Unassigned') : undefined;
  const canEditProfile = isAdminOrSuperAdmin || (isSalesRep && selectedUser?.role === 'client');
  const canBookProfile = selectedUser?.role === 'client' && can('book-shoot', 'create');
  const canImpersonateProfile = selectedUser && !isImpersonating
    && String(selectedUser.id) !== String(currentUser?.id)
    && selectedUser.can_impersonate !== false
    && canImpersonateAccount(currentUserRole, selectedUser);

  const changeProfileOpen = (open: boolean) => {
    setUserProfileDialogOpen(open);
    if (!open && accountParam) {
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        next.delete('account');
        return next;
      }, { replace: true });
    }
  };

  const runProfileAction = (action: (user: UserType) => void) => {
    if (!selectedUser) return;
    changeProfileOpen(false);
    action(selectedUser);
  };

  const handleImportAccounts = (_file?: File) => {
    // File parameter ignored - dialog handles file selection
    setIsImportDialogOpen(true);
  };

  const handleImportComplete = () => Promise.all([
    queryClient.invalidateQueries({ queryKey: legacyKey }),
    queryClient.invalidateQueries({ queryKey: ['account-directory-search', identity] }),
  ]);

  const paginationListRef = usePaginationScrollReset(currentPage, { pageSize: itemsPerPage, isLoading: loading || (useServerSearch && accountSearch.isFetching) });
  return (
    <DashboardLayout>
      <div className="space-y-2 px-0 pt-0.5 pb-3 sm:space-y-4 sm:px-6 sm:pb-6 sm:pt-0">
        <PageHeader
          badge="Team"
          title="Accounts"
          description="Manage your team members and their permissions"
          icon={UsersIcon}
          hideIntroOnMobile
          action={
            <div data-accounts-toolbar className="flex w-full min-w-0 items-center gap-1.5 sm:w-auto sm:gap-2">
              {canUseTopLevelTabs ? (
                <AccountsSectionSelect
                  value={activeTab}
                  onValueChange={setActiveTab}
                  showPermissions={showPermissionsTab}
                  showLinking={showLinkingTab}
                  showInactive={showInactiveTab}
                />
              ) : (
                <span className="min-w-0 flex-1 truncate text-base font-semibold sm:hidden">Accounts</span>
              )}
              {/* Search input in header */}
              <div data-page-search-container className="relative min-w-0 flex-1 sm:flex-none">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <PageSearch scope="accounts" scopeLabel="Accounts" onResultOpen={result => { const account = accountListUsers.find(row => String(row.id) === result.id) ?? users.find(row => String(row.id) === result.id); if (account) { setSelectedUser(account); setUserProfileDialogOpen(true); } }} searchId="accounts"  active={activeTab === 'accounts'} priority={10} filters={{ role: filterRole, rep: repFilter, status: activeOnly ? 'active' : undefined }} searchLoading={useServerSearch && (accountSearch.isFetching || debouncedAccountQuery !== searchQuery.trim())} searchError={useServerSearch && accountSearch.isError} searchResults={pageSearchResults(useServerSearch ? accountListUsers : sortedUsers, 'accounts', '/accounts?account={id}')}
                  placeholder="Search..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 h-10 w-full sm:w-[180px]"
                />
              </div>
              <Button
                onClick={handleAddAccount}
                className="h-11 shrink-0 gap-1.5 rounded-xl px-3 sm:h-10 sm:rounded-md sm:px-4 bg-gradient-to-r from-[#4FA8FF] via-[#3E8BFF] to-[#2F6DFF] text-white shadow-md shadow-blue-500/20 sm:shadow-lg sm:shadow-blue-500/30 transition-all duration-200 hover:from-[#63B4FF] hover:via-[#4C94FF] hover:to-[#3775FF]"
              >
                <PlusCircle className="h-4 w-4" />
                <span className="text-xs font-semibold sm:hidden">New</span>
                <span className="hidden sm:inline">Add Account</span>
              </Button>
              {activeTab === 'accounts' && (
                <div className="ml-auto shrink-0 sm:hidden">
                  <AccountsHeader
                    onExport={handleExport}
                    onImport={handleImportAccounts}
                    onSearch={setSearchQuery}
                    searchQuery={searchQuery}
                    onFilterChange={setFilterRole}
                    selectedFilter={filterRole}
                    viewMode={viewMode}
                    onViewModeChange={setViewMode}
                    repFilter={repFilter}
                    onRepFilterChange={setRepFilter}
                    repOptions={repOptions}
                    sort={accountSort}
                    onSortChange={handleSortChange}
                    currentUserRole={currentUserRole}
                  />
                </div>
              )}
            </div>
          }
        />

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          {/* Tabs row with inline controls */}
          <div className={`mb-3 flex-col gap-4 sm:flex xl:grid xl:grid-cols-[minmax(0,1fr)_auto] xl:items-center xl:gap-3${canUseTopLevelTabs && activeTab !== 'permissions' ? ' hidden' : ' flex'}${!canUseTopLevelTabs && activeTab === 'accounts' ? ' mobile-sticky-tabs' : ''}`}>
            {/* Show top-level tabs for admin/superadmin, role pills for editing_manager */}
            <div className={`min-w-0 overflow-hidden${canUseTopLevelTabs ? ' hidden sm:block' : ''}`}>
            {canUseTopLevelTabs ? (
              <AccountsSectionTabs
                showPermissions={showPermissionsTab}
                showLinking={showLinkingTab}
                showInactive={showInactiveTab}
              />
            ) : (
              <AccountsStatsCards
                stats={roleStats}
                selectedRole={filterRole === 'all' ? null : filterRole}
                onRoleSelect={(role) => setFilterRole(directoryRole(role))}
                activeOnly={activeOnly}
                onActiveOnlyChange={checked => updateFilters(filterRole, checked)}
              />
            )}
            </div>

            {/* Inline controls - only show on accounts tab */}
            {activeTab === 'accounts' && (
              <div className="hidden sm:flex sm:justify-end lg:min-w-fit">
                <AccountsHeader
                  onExport={handleExport}
                  onImport={handleImportAccounts}
                  onSearch={setSearchQuery}
                  searchQuery={searchQuery}
                  onFilterChange={setFilterRole}
                  selectedFilter={filterRole}
                  viewMode={viewMode}
                  onViewModeChange={setViewMode}
                  repFilter={repFilter}
                  onRepFilterChange={setRepFilter}
                  repOptions={repOptions}
                  sort={accountSort}
                  onSortChange={handleSortChange}
                  currentUserRole={currentUserRole}
                />
              </div>
            )}

            {/* Roles / Users switch shares the tab row so it doesn't cost a line of vertical space */}
            {activeTab === 'permissions' && showPermissionsTab && (
              <div className="flex justify-end lg:min-w-fit">
                <PermissionsModeTabs value={permissionsMode} onChange={setPermissionsMode} />
              </div>
            )}
          </div>

          <TabsContent ref={paginationListRef} data-pagination-list value="accounts" className="space-y-3 sm:space-y-6">
            {/* Stats Cards - role pills for admin/superadmin and sales reps */}
            {(isAdminOrSuperAdmin || isSalesRep) && (
              <AccountsStatsCards
                stats={roleStats}
                selectedRole={filterRole === 'all' ? null : filterRole}
                onRoleSelect={(role) => setFilterRole(directoryRole(role))}
                activeOnly={activeOnly}
                onActiveOnlyChange={checked => updateFilters(filterRole, checked)}
                className="mobile-sticky-tabs"
              />
            )}

            {loading || (useServerSearch && (accountSearch.isLoading || debouncedAccountQuery !== searchQuery.trim())) ? (
              <HorizontalLoader message="Loading accounts..." />
            ) : (useServerSearch ? accountSearch.isError : legacyDirectory.isError) ? (<div role="alert">Accounts could not load. <Button variant="outline" onClick={() => void (useServerSearch ? accountSearch.refetch() : legacyDirectory.refetch())}>Retry</Button></div>) : accountTotal === 0 ? (
              <EmptyState icon={hasFilters ? 'search' : 'accounts'} title={hasFilters ? 'No matching accounts' : 'No accounts yet'} description="Accounts will appear here when they are added and match your filters." className="rounded-lg bg-muted/30" action={hasFilters ? <Button variant="outline" onClick={clearFilters}>Clear Filters</Button> : can('accounts', 'create') ? <Button onClick={handleAddAccount}>Add Account</Button> : undefined} />
            ) : viewMode === 'grid' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-6">
                {accountListUsers.map((user) => (
                  <AccountCard
                    key={user.id}
                    user={user}
                    onEdit={handleEditUser}
                    onAssignRep={handleAssignRep}
                    onChangeRole={handleChangeRole}
                    onConvertType={handleConvertType}
                    onManageStatus={handleManageAccountStatus}
                    onManagePermissions={showPermissionsTab ? handleManagePermissions : undefined}
                    onResetPassword={handleResetPassword}
                    onImpersonate={handleImpersonate}
                    onManageNotifications={handleManageNotifications}
                    onLinkClientBranding={handleLinkClientBranding}
                    onViewProfile={handleViewProfile} onResendVerification={handleResendVerification}
                    onDeleteUser={requestDeleteUser}
                    clientMenuActions={getClientMenuHandlers(user)}
                  />
                ))}
              </div>
            ) : (
              <AccountList
                users={accountListUsers}
                sort={accountSort}
                onColumnSort={handleColumnSort}
                onEdit={handleEditUser}
                onAssignRep={handleAssignRep}
                onChangeRole={handleChangeRole}
                onConvertType={handleConvertType}
                onManageStatus={handleManageAccountStatus}
                onManagePermissions={showPermissionsTab ? handleManagePermissions : undefined}
                onResetPassword={handleResetPassword}
                onImpersonate={handleImpersonate}
                onManageNotifications={handleManageNotifications}
                onLinkClientBranding={handleLinkClientBranding}
                onViewProfile={handleViewProfile} onResendVerification={handleResendVerification}
                onDeleteUser={requestDeleteUser}
                getClientMenuActions={getClientMenuHandlers}
              />
            )}

            {/* Pagination */}
            {accountTotal > 0 && (
              <AccountsPagination
                currentPage={currentPage}
                totalPages={totalPages}
                totalItems={accountTotal}
                itemsPerPage={itemsPerPage}
                onPageChange={setCurrentPage}
                onItemsPerPageChange={(count) => {
                  setItemsPerPage(count);
                  setCurrentPage(1);
                }}
              />
            )}
          </TabsContent>

          {showPermissionsTab && (
            <TabsContent value="permissions" className="mt-6">
              <PermissionsManager initialUserId={permissionsUserParam} mode={permissionsMode} onModeChange={setPermissionsMode} />
            </TabsContent>
          )}

          {showLinkingTab && (
            <TabsContent value="linking" className="mt-6">
              <AccountLinkingManager />
            </TabsContent>
          )}

          {showInactiveTab && (
            <TabsContent value="inactive" className="mt-6 space-y-6">
              {showDeletedAccounts && <DeletedAccountsPanel />}
              <InactiveClientsPanel />
            </TabsContent>
          )}

          <TabsContent value="insights" className="space-y-6 mt-6">
            <div className="rounded-2xl border border-slate-200/60 bg-white dark:border-slate-800 dark:bg-slate-900 p-5 shadow-sm">
              <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">Team focus</p>
                  <p className="text-sm text-muted-foreground">Dive into month-to-date momentum by role.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {INSIGHT_ROLE_OPTIONS.map((option) => {
                    const isActive = activeInsightsRole === option.value;
                    const roleCount = insightAccountsByRole[option.value]?.length || 0;
                    return (
                      <Button
                        key={option.value}
                        type="button"
                        size="sm"
                        variant={isActive ? 'default' : 'outline'}
                        onClick={() => setActiveInsightsRole(option.value)}
                        className={`rounded-full px-4 ${isActive ? 'shadow-lg' : 'bg-transparent dark:border-white/20 dark:text-white/80'}`}
                      >
                        <span className="mr-2 text-sm font-semibold">{option.tabLabel}</span>
                        <span className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground dark:text-white/70">
                          {roleCount} active
                        </span>
                      </Button>
                    );
                  })}
                </div>
              </div>
            </div>

            {activeInsightAccounts.length ? (
              <InteractionCloud
                accounts={activeInsightAccounts}
                showCloud={showInteractionCloud}
                onToggle={() => setShowInteractionCloud((prev) => !prev)}
                headline={activeInsightMeta?.headline}
                subline={activeInsightMeta?.description}
                metric={activeInsightMeta?.metric}
              />
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-12 text-center">
                <EmptyState icon="reports" title={<>No momentum data yet</>} size="compact" />
                <p className="mt-1 text-sm text-muted-foreground">
                  Bookings for this role will appear here once shoots are logged this month.
                </p>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>

      <ClientDetails
        open={clientDetailsOpen}
        onOpenChange={setClientDetailsOpen}
        client={selectedClient}
        onEdit={handleEditClient}
        onBookShoot={handleBookShoot}
      />

      <ClientForm
        open={clientFormOpen}
        onOpenChange={setClientFormOpen}
        formData={clientFormData}
        setFormData={setClientFormData}
        isEditing={isEditing}
        showUploadOptions={showUploadOptions}
        setShowUploadOptions={setShowUploadOptions}
        onSubmit={handleClientFormSubmit}
      />

      {selectedUser && (
        <>
          <UserProfileDialog
            key={selectedUser.id}
            open={userProfileDialogOpen}
            onOpenChange={changeProfileOpen}
            user={selectedUser}
            onEdit={canEditProfile ? () => runProfileAction(handleEditUser) : undefined}
            onImpersonate={canImpersonateProfile ? () => handleImpersonate(selectedUser) : undefined}
            onBookShoot={canBookProfile ? (event) => runProfileAction((account) => handleBookShoot(
              { id: String(account.id), name: account.name, company: account.company ?? '' }, event,
            )) : undefined}
            onManageNotifications={isAdminOrSuperAdmin ? () => runProfileAction(handleManageNotifications) : undefined}
            onResetPassword={isAdminOrSuperAdmin ? () => runProfileAction(handleResetPassword) : undefined}
            canOpenShoot={can('shoots', 'view')}
            onResendVerification={handleResendVerification}
            onReviewAddressChange={reviewAddressChange}
            isResendingVerification={selectedUser.id === resendingUserId}
            resendFeedback={String(resendFeedback?.user?.id ?? '') === String(selectedUser.id) ? resendFeedback : null}
            isReviewingAddress={selectedUser.id === reviewingAddressUserId}
            accountRep={selectedUserAccountRep}
          />

          <ResetPasswordDialog
            open={resetPasswordDialogOpen}
            onOpenChange={setResetPasswordDialogOpen}
            user={selectedUser}
            onSendResetLink={handleSendResetLink}
            onUpdatePassword={handleUpdatePassword}
          />

          <RoleChangeDialog
            open={roleChangeDialogOpen}
            onOpenChange={setRoleChangeDialogOpen}
            user={selectedUser}
            onSubmit={handleUpdateRoles}
          />

          <AccountStatusControls
            open={accountStatusDialogOpen}
            onOpenChange={setAccountStatusDialogOpen}
            user={selectedUser}
            onStatusChanged={handleAccountStatusChanged}
            onSessionExpired={handleSessionExpired}
          />

          <AccountTypeConverter
            open={accountTypeConverterOpen}
            onOpenChange={setAccountTypeConverterOpen}
            user={selectedUser}
            onConverted={handleAccountTypeConverted}
            onSessionExpired={handleSessionExpired}
          />

          <NotificationSettingsDialog
            open={notificationSettingsDialogOpen}
            onOpenChange={setNotificationSettingsDialogOpen}
            user={selectedUser}
            onSubmit={handleUpdateNotifications}
          />

          <LinkClientBrandingDialog
            open={linkClientBrandingDialogOpen}
            onOpenChange={setLinkClientBrandingDialogOpen}
            user={selectedUser}
            onSubmit={handleUpdateClientBranding}
          />
        </>
      )}

      {(isNewAccountOpen || editUserDialogOpen) && (
        <React.Suspense fallback={null}>
          <AccountForm
            open
            onOpenChange={(open) => {
              if (!open) {
                setIsNewAccountOpen(false);
                setEditUserDialogOpen(false);
              }
            }}
            onSubmit={editUserDialogOpen ? handleUpdateUser : handleNewAccount}
            initialData={editUserDialogOpen ? selectedUser : undefined}
          />
        </React.Suspense>
      )}

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete account?</AlertDialogTitle>
            <AlertDialogDescription>
              This moves{' '}
              <span className="font-semibold">{userPendingDelete?.name}</span> to Deleted Accounts.
              Their email is freed for reuse immediately and they can no longer log in. You can
              restore the account within <span className="font-semibold">14 days</span> from the
              Deleted tab; after that it is permanently anonymized. Shoots, invoices, and payment
              history are preserved.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingUser}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteUser}
              disabled={isDeletingUser}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {isDeletingUser ? 'Deleting...' : 'Delete Account'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ImportAccountsDialog
        isOpen={isImportDialogOpen}
        onClose={() => setIsImportDialogOpen(false)}
        onImportComplete={handleImportComplete}
      />
    </DashboardLayout>
  );
};
