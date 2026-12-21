import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import type { UserData, UserRole, AuthSession } from '@/types/auth';
import { hasShowOfficePhoneFlag, readOfficePhone, readShowOfficePhoneOnTour } from '@/utils/officePhone';
import { API_BASE_URL } from '@/config/env';
import { normalizeEmailHealth } from '@/utils/emailHealth';
import { getStoredAuthToken } from '@/utils/authToken';
import { hasUploadsProtectedFromNavigation, stopUploadsForAuthChange, subscribeUploadNavigationProtection } from '@/lib/uploadNavigationProtection';
import { AlertDialog, AlertDialogAction, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { trackTelemetryBlocker } from '@/features/system-overview/telemetryClient';
import { fetchCurrentUserProfile } from '@/utils/userProfileClient';
import { CLIENT_BOOKING_PROMPT_KEY } from '@/features/dashboard/utils/clientBookingLogin';
import { dismissDashboardInstallSuggestion, startDashboardInstallSuggestion } from '@/hooks/useDashboardInstallSuggestion';
import { canImpersonateAccount } from '@/utils/impersonation';

// Define the Role type via shared types
export type Role = UserRole;

// Align local User shape with global UserData definition
export type User = UserData;

interface AuthContextType {
  user: UserData | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  role: Role;
  session: AuthSession | null;
  login: (userData: UserData, token?: string) => void;
  logout: () => void;
  setUserRole: (role: Role) => void;
  setUser: (userData: UserData) => void;
  impersonate: (user: UserData) => void;
  stopImpersonating: () => void;
  isImpersonating: boolean;
  originalUser: UserData | null;
}

// Create a context object
const AuthContext = createContext<AuthContextType>({
  user: null,
  isAuthenticated: false,
  isLoading: true,
  role: 'client',
  session: null,
  login: () => {},
  logout: () => {},
  setUserRole: () => {},
  setUser: () => {},
  impersonate: () => {},
  stopImpersonating: () => {},
  isImpersonating: false,
  originalUser: null,
});

// Custom hook to use the auth context
export const useAuth = () => useContext(AuthContext);

interface AuthProviderProps {
  children: React.ReactNode;
}

const buildSession = (token: string, user: UserData, role: Role): AuthSession => ({
  accessToken: token,
  refreshToken: null,
  tokenType: 'bearer',
  expiresIn: 3600,
  issuedAt: Math.floor(Date.now() / 1000),
  expiresAt: Math.floor(Date.now() / 1000) + 3600,
  user: {
    id: user.id,
    email: user.email,
    role,
    metadata: user.metadata || {},
    createdAt: user.createdAt || new Date().toISOString(),
  },
});

const normalizeRole = (role?: string | null): Role => {
  if (!role) return 'admin';
  if (['salesrep', 'sales_rep', 'rep', 'representative'].includes(role.trim().toLowerCase().replace(/[- ]/g, '_'))) return 'salesRep';
  return role as Role;
};

// Coerce any backend-returned value to a clean string (or null if it cannot be
// meaningfully represented).  Prevents downstream `.trim()` / `.charAt()` /
// `.split()` crashes when a column is unexpectedly serialized as an array,
// object, number, or boolean.
const toStringOrNull = (value: unknown): string | null => {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return null;
};

const toStringOrUndefined = (value: unknown): string | undefined => {
  const result = toStringOrNull(value);
  return result ?? undefined;
};

const normalizeApiUser = (apiUser: any, base?: UserData | null): UserData => {
  const role = normalizeRole(apiUser?.role ?? base?.role);
  return {
    ...(base ?? {}),
    ...(apiUser ?? {}),
    id: String(apiUser?.id ?? base?.id ?? ''),
    name: toStringOrNull(apiUser?.name) ?? toStringOrNull(base?.name) ?? '',
    email: toStringOrNull(apiUser?.email) ?? toStringOrNull(base?.email) ?? '',
    role,
    avatar: toStringOrUndefined(apiUser?.avatar) ?? toStringOrUndefined(base?.avatar),
    phone:
      toStringOrUndefined(apiUser?.phone) ??
      toStringOrUndefined(apiUser?.phonenumber) ??
      toStringOrUndefined(apiUser?.phone_number) ??
      toStringOrUndefined(base?.phone),
    office_phone: (apiUser && typeof apiUser === 'object' && ('office_phone' in apiUser || 'officePhone' in apiUser))
      ? (readOfficePhone(apiUser) || null)
      : (base?.office_phone ?? null),
    show_office_phone_on_tour: hasShowOfficePhoneFlag(apiUser)
      ? readShowOfficePhoneOnTour(apiUser)
      : (hasShowOfficePhoneFlag(base) ? readShowOfficePhoneOnTour(base) : true),
    address: toStringOrUndefined(apiUser?.address) ?? toStringOrUndefined(base?.address),
    city: toStringOrUndefined(apiUser?.city) ?? toStringOrUndefined(base?.city),
    state: toStringOrUndefined(apiUser?.state) ?? toStringOrUndefined(base?.state),
    zipcode:
      toStringOrUndefined(apiUser?.zipcode) ??
      toStringOrUndefined(apiUser?.zip) ??
      toStringOrUndefined(base?.zipcode),
    timezone: toStringOrUndefined(apiUser?.timezone) ?? toStringOrUndefined(base?.timezone),
    company:
      toStringOrUndefined(apiUser?.company) ??
      toStringOrUndefined(apiUser?.company_name) ??
      toStringOrUndefined(base?.company),
    companyNotes:
      toStringOrUndefined(apiUser?.companyNotes) ??
      toStringOrUndefined(apiUser?.company_notes) ??
      toStringOrUndefined(base?.companyNotes),
    shootCcEmails: apiUser?.shootCcEmails ?? apiUser?.shoot_cc_emails ?? base?.shootCcEmails ?? base?.shoot_cc_emails ?? [],
    shoot_cc_emails: apiUser?.shoot_cc_emails ?? apiUser?.shootCcEmails ?? base?.shoot_cc_emails ?? base?.shootCcEmails ?? [],
    clientDiscountType: apiUser?.clientDiscountType ?? apiUser?.client_discount_type ?? base?.clientDiscountType ?? base?.client_discount_type ?? null,
    client_discount_type: apiUser?.client_discount_type ?? apiUser?.clientDiscountType ?? base?.client_discount_type ?? base?.clientDiscountType ?? null,
    clientDiscountValue: apiUser?.clientDiscountValue ?? apiUser?.client_discount_value ?? base?.clientDiscountValue ?? base?.client_discount_value ?? null,
    client_discount_value: apiUser?.client_discount_value ?? apiUser?.clientDiscountValue ?? base?.client_discount_value ?? base?.clientDiscountValue ?? null,
    bio: apiUser?.bio ?? base?.bio,
    about: apiUser?.about ?? base?.about,
    username: apiUser?.username ?? base?.username,
    facebookUrl: apiUser?.facebookUrl ?? apiUser?.facebook_url ?? base?.facebookUrl,
    twitterUrl: apiUser?.twitterUrl ?? apiUser?.twitter_url ?? base?.twitterUrl,
    linkedinUrl: apiUser?.linkedinUrl ?? apiUser?.linkedin_url ?? base?.linkedinUrl,
    pinterestUrl: apiUser?.pinterestUrl ?? apiUser?.pinterest_url ?? base?.pinterestUrl,
    createdAt: apiUser?.created_at ?? apiUser?.createdAt ?? base?.createdAt,
    isActive: apiUser?.account_status ? apiUser?.account_status === 'active' : base?.isActive,
    metadata: apiUser?.metadata ?? base?.metadata ?? {},
    email_health: normalizeEmailHealth(apiUser?.email_health ?? base?.email_health),
  };
};

const AUTH_SESSION_FINGERPRINT_KEY = 'auth_session_fingerprint';

const clearSessionScopedCaches = () => {
  if (typeof window === 'undefined') return;
  const keysToRemove = ['photographers_cache', 'photographers_cache_time', CLIENT_BOOKING_PROMPT_KEY];

  keysToRemove.forEach((key) => sessionStorage.removeItem(key));

  Object.keys(sessionStorage)
    .filter((key) => key.startsWith('photographers_cache:'))
    .forEach((key) => sessionStorage.removeItem(key));
};

const getOriginalUserIdFromStorage = () => {
  if (typeof window === 'undefined') return null;

  const storedOriginalUser = localStorage.getItem('originalUser');
  if (!storedOriginalUser) return null;

  try {
    const parsedOriginalUser = JSON.parse(storedOriginalUser);
    return parsedOriginalUser?.id ? String(parsedOriginalUser.id) : null;
  } catch {
    return null;
  }
};

const buildAuthFingerprint = ({
  user,
  role,
  isAuthenticated,
  token,
  originalUserId,
}: {
  user: UserData | null;
  role: Role;
  isAuthenticated: boolean;
  token: string | null;
  originalUserId?: string | null;
}) => {
  if (!user || !isAuthenticated || !token) {
    return 'guest';
  }

  return `${String(user.id)}:${role}:${originalUserId || 'none'}`;
};

const getPersistedAuthFingerprint = (): string => {
  if (typeof window === 'undefined') return 'guest';

  const storedToken = getStoredAuthToken();
  const storedUser = localStorage.getItem('user');

  if (!storedToken || !storedUser) {
    return 'guest';
  }

  try {
    const parsedUser = normalizeApiUser(JSON.parse(storedUser));
    return buildAuthFingerprint({
      user: parsedUser,
      role: normalizeRole(parsedUser.role),
      isAuthenticated: true,
      token: storedToken,
      originalUserId: getOriginalUserIdFromStorage(),
    });
  } catch {
    return 'guest';
  }
};



export const AuthProvider = ({ children }: AuthProviderProps) => {
  const [user, setUser] = useState<UserData | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [role, setRole] = useState<Role>('client');
  const [session, setSession] = useState<AuthSession | null>(null);
  const [originalUser, setOriginalUser] = useState<UserData | null>(null);
  const [isImpersonating, setIsImpersonating] = useState<boolean>(false);
  const [uploadSessionChanged, setUploadSessionChanged] = useState(false);
  const uploadSessionChangedRef = useRef(false);
  const uploadsProtected = useSyncExternalStore(subscribeUploadNavigationProtection, hasUploadsProtectedFromNavigation, () => false);
  const userRef = useRef<UserData | null>(user);
  const originalUserRef = useRef<UserData | null>(originalUser);
  const isImpersonatingRef = useRef(isImpersonating);

  userRef.current = user;
  originalUserRef.current = originalUser;
  isImpersonatingRef.current = isImpersonating;

  // Monotonically increasing counter bumped every time impersonate() or
  // stopImpersonating() writes new user state.  Any async operation that
  // captured an earlier epoch must NOT write state — the impersonation
  // transition has already superseded whatever it was going to write.
  const impersonationEpochRef = React.useRef(0);

  // AbortController for the initial /api/user refresh — impersonate() cancels it
  // so a stale response can never overwrite the impersonated user.
  const refreshAbortRef = React.useRef<AbortController | null>(null);
  const hydratedProfileUserIdRef = useRef<string | null>(null);

  const clearStoredAuth = useCallback(() => {
    dismissDashboardInstallSuggestion();
    if (typeof window === 'undefined') return;
    refreshAbortRef.current?.abort();
    refreshAbortRef.current = null;
    hydratedProfileUserIdRef.current = null;
    localStorage.removeItem('authToken');
    localStorage.removeItem('token');
    localStorage.removeItem('access_token');
    localStorage.removeItem('user');
    localStorage.removeItem('originalUser');
    sessionStorage.removeItem(AUTH_SESSION_FINGERPRINT_KEY);
    clearSessionScopedCaches();
  }, []);

  const syncSessionForUser = useCallback((nextUser: UserData, nextRole: Role) => {
    const token = getStoredAuthToken();
    setSession(token ? buildSession(token, nextUser, nextRole) : null);
  }, []);

  // Initialize auth state from localStorage on component mount
  useEffect(() => {
    const storedOriginalUser = localStorage.getItem('originalUser');
    if (storedOriginalUser) {
      try {
        setOriginalUser(JSON.parse(storedOriginalUser));
        setIsImpersonating(true);
      } catch (e) {
        localStorage.removeItem('originalUser');
      }
    }

    const storedUser = localStorage.getItem('user');
    const storedToken = getStoredAuthToken();

    let initialUser: UserData | null = null;

    if (storedUser && storedToken) {
      try {
        const parsedUser = JSON.parse(storedUser);
        const normalizedUser = normalizeApiUser(parsedUser);
        const normalizedRole = normalizeRole(normalizedUser.role);
        initialUser = normalizedUser;
        setUser(normalizedUser);
        setIsAuthenticated(true);
        setRole(normalizedRole);
        setSession(buildSession(storedToken, normalizedUser, normalizedRole));
      } catch (error) {
        console.error('Error parsing stored user:', error);
        clearStoredAuth();
        setUser(null);
        setIsAuthenticated(false);
        setRole('client');
        setSession(null);
      }
    } else {
      clearStoredAuth();
      setUser(null);
      setIsAuthenticated(false);
      setRole('client');
      setSession(null);
    }

    const refreshUser = async () => {
      if (!storedToken) return;
      // Skip server refresh when impersonating — the stored token belongs to the
      // admin, so /api/user would return admin data and overwrite the impersonated
      // user.  We already loaded the impersonated user from localStorage above.
      const isCurrentlyImpersonating = !!localStorage.getItem('originalUser');
      if (isCurrentlyImpersonating) return;

      const hydrationUserId = initialUser?.id ? String(initialUser.id) : null;
      if (!hydrationUserId || hydratedProfileUserIdRef.current === hydrationUserId) return;
      hydratedProfileUserIdRef.current = hydrationUserId;

      // Snapshot the epoch BEFORE the async work begins.
      const epochAtStart = impersonationEpochRef.current;

      // Create an AbortController so impersonate() can cancel this in-flight request.
      const controller = new AbortController();
      refreshAbortRef.current = controller;

      try {
        const apiUser = await fetchCurrentUserProfile({
          token: storedToken,
          signal: controller.signal,
        });

        // Re-check after the async gap — impersonation may have started while
        // the fetch was in flight.  If so, discard this (now stale) response.
        if (localStorage.getItem('originalUser')) return;
        if (impersonationEpochRef.current !== epochAtStart) return;
        if (controller.signal.aborted) return;

        if (apiUser && typeof apiUser === 'object' && '__status' in (apiUser as object)) {
          const status = Number((apiUser as { __status?: number }).__status);
          if (status === 401 || status === 419) {
            clearStoredAuth();
            setUser(null);
            setIsAuthenticated(false);
            setRole('client');
            setSession(null);
          }
          return;
        }

        if (!apiUser || typeof apiUser !== 'object') {
          return;
        }

        // Final guard before writing state — another async gap just passed.
        if (localStorage.getItem('originalUser')) return;
        if (impersonationEpochRef.current !== epochAtStart) return;

        const normalizedUser = normalizeApiUser(apiUser, initialUser);
        const normalizedRole = normalizeRole(normalizedUser.role);

        localStorage.setItem('user', JSON.stringify(normalizedUser));
        setUser(normalizedUser);
        setIsAuthenticated(true);
        setRole(normalizedRole);
        setSession(buildSession(storedToken, normalizedUser, normalizedRole));
      } catch (error) {
        if ((error as DOMException)?.name === 'AbortError') return;
        console.warn('Failed to refresh user data', error);
      } finally {
        if (refreshAbortRef.current === controller) {
          refreshAbortRef.current = null;
        }
      }
    };

    refreshUser();
    setIsLoading(false);
  }, [clearStoredAuth]);

  // Login function
  const login = useCallback((userData: UserData, authToken?: string) => {
    // Persist the auth token FIRST so any subsequent fetches (including the
    // post-login refresh below) carry the correct Authorization header.
    if (authToken) {
      if (typeof window !== 'undefined') {
        localStorage.setItem('authToken', authToken);
        localStorage.setItem('token', authToken);
        localStorage.setItem('access_token', authToken);
      }
    }

    const tokenToUse = authToken || getStoredAuthToken();

    // Normalize the incoming user through the SAME pipeline as the reload/init
    // path so fresh-login and reload produce identically shaped user objects
    // (e.g. shootCcEmails/clientDiscount*/metadata defaults).  Without this,
    // the Dashboard first-render on a just-logged-in account crashed because
    // downstream components expect those defaults.
    const normalizedUser = normalizeApiUser(userData);
    const roleToUse = normalizeRole(normalizedUser.role);
    normalizedUser.role = roleToUse;

    // Store the normalized user so any later reload picks up the same shape.
    localStorage.setItem('user', JSON.stringify(normalizedUser));
    clearSessionScopedCaches();
    setUser(normalizedUser);
    setIsAuthenticated(true);
    setRole(roleToUse);

    if (tokenToUse) {
      if (roleToUse === 'client') {
        sessionStorage.setItem(CLIENT_BOOKING_PROMPT_KEY, String(normalizedUser.id));
      }
      startDashboardInstallSuggestion();
      syncSessionForUser(normalizedUser, roleToUse);
    } else {
      setSession(null);
    }

    console.log('Login successful, user role:', roleToUse);

    // Mirror the reload path: fire a background /api/user refresh so
    // server-managed fields (metadata.specialties, email_health details,
    // discount config, timezone, etc.) are populated immediately after login
    // instead of only after the next page reload.
    if (
      tokenToUse
      && typeof window !== 'undefined'
      && hydratedProfileUserIdRef.current !== String(normalizedUser.id)
    ) {
      hydratedProfileUserIdRef.current = String(normalizedUser.id);
      // Abort any in-flight refresh from the init effect.
      refreshAbortRef.current?.abort();

      const epochAtStart = impersonationEpochRef.current;
      const controller = new AbortController();
      refreshAbortRef.current = controller;

      void fetchCurrentUserProfile({
        token: tokenToUse,
        signal: controller.signal,
        force: true,
      })
        .then((apiUser) => {
          // Guard against impersonation starting during the async gap.
          if (localStorage.getItem('originalUser')) return;
          if (impersonationEpochRef.current !== epochAtStart) return;
          if (controller.signal.aborted) return;
          if (!apiUser || typeof apiUser !== 'object' || '__status' in (apiUser as object)) return;

          const refreshed = normalizeApiUser(apiUser, normalizedUser);
          const refreshedRole = normalizeRole(refreshed.role);

          localStorage.setItem('user', JSON.stringify(refreshed));
          setUser(refreshed);
          setRole(refreshedRole);
          syncSessionForUser(refreshed, refreshedRole);
        })
        .catch((error) => {
          if ((error as DOMException)?.name === 'AbortError') return;
          console.warn('Failed to refresh user data after login', error);
        })
        .finally(() => {
          if (refreshAbortRef.current === controller) {
            refreshAbortRef.current = null;
          }
        });
    }
  }, [syncSessionForUser]);

  // Logout function
  const logout = useCallback(() => {
    const token = getStoredAuthToken();

    if (token && typeof window !== 'undefined') {
      // The stored bearer token always belongs to the original signed-in user.
      // Remove impersonation state before the globally patched fetch inspects
      // localStorage, otherwise it would add the impersonated user's header.
      localStorage.removeItem('originalUser');

      try {
        void fetch(`${API_BASE_URL}/api/logout`, {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
          keepalive: true,
        }).catch(() => undefined);
      } catch {
        // Local sign-out must still complete if the revocation request cannot start.
      }
    }

    clearStoredAuth();
    setUser(null);
    setOriginalUser(null);
    setIsImpersonating(false);
    setIsAuthenticated(false);
    setRole('client');
    setSession(null);
    console.log('User logged out');
  }, [clearStoredAuth]);

  const impersonate = useCallback((targetUser: UserData) => {
    const currentUser = userRef.current;
    if (!currentUser) return;
    const actor = originalUserRef.current ?? currentUser;
    if (!canImpersonateAccount(normalizeRole(actor.role), targetUser)) return;

    // Bump the epoch so any in-flight async work (refreshUser, fetches, etc.)
    // that captured an earlier epoch will silently discard its result.
    impersonationEpochRef.current += 1;

    // Cancel any in-flight /api/user refresh so its stale response can't
    // overwrite the impersonated user we're about to set.
    refreshAbortRef.current?.abort();
    refreshAbortRef.current = null;

    // Store the original actor before changing the effective user.
    if (!isImpersonatingRef.current) {
      const adminSnapshot = { ...currentUser };
      localStorage.setItem('originalUser', JSON.stringify(adminSnapshot));
      setOriginalUser(adminSnapshot);
      setIsImpersonating(true);
    }

    // Normalize the target user data
    const roleToUse = normalizeRole(targetUser.role);
    const updatedUserData: UserData = {
      ...targetUser,
      id: String(targetUser.id),
      role: roleToUse,
      metadata: targetUser.metadata || {},
    };

    // Write to localStorage synchronously so that any subsequent API calls
    // (even from other modules reading localStorage directly) pick up the
    // impersonated user immediately.
    localStorage.setItem('user', JSON.stringify(updatedUserData));

    // Clear cached shoots so the new user context gets fresh data
    localStorage.removeItem('shoots');
    clearSessionScopedCaches();

    // Update React state
    setUser(updatedUserData);
    setRole(roleToUse);

    // Keep the actor's token so the backend can authorize each impersonated request.
    syncSessionForUser(updatedUserData, roleToUse);
    
    console.log(`Impersonating user: ${targetUser.name} (${targetUser.email}), id=${updatedUserData.id}, epoch=${impersonationEpochRef.current}`);
  }, [syncSessionForUser]);

  const stopImpersonating = useCallback(() => {
    const userToRestore = originalUserRef.current;
    if (!userToRestore) return;

    // Bump the epoch so any in-flight async work from the impersonated
    // session silently discards its result.
    impersonationEpochRef.current += 1;

    // Write localStorage FIRST so any in-flight or subsequent API calls
    // immediately stop sending the impersonation header.
    localStorage.removeItem('originalUser');
    localStorage.setItem('user', JSON.stringify(userToRestore));
    // Clear cached shoots so dashboard re-fetches for the admin context
    localStorage.removeItem('shoots');
    clearSessionScopedCaches();
    
    const restoredRole = normalizeRole(userToRestore.role);
    setUser(userToRestore);
    setRole(restoredRole);
    setIsImpersonating(false);
    setOriginalUser(null);

    // Restore session
    syncSessionForUser(userToRestore, restoredRole);
    
    console.log('Stopped impersonating, restored original user:', userToRestore.name);
  }, [syncSessionForUser]);

  const setUserRole = useCallback((newRole: Role) => {
    const currentUser = userRef.current;
    if (currentUser) {
      const normalizedRole = normalizeRole(newRole);
      const updatedUser = { ...currentUser, role: normalizedRole };
      setUser(updatedUser);
      localStorage.setItem('user', JSON.stringify(updatedUser));
      setRole(normalizedRole);
      syncSessionForUser(updatedUser, normalizedRole);
      console.log('User role updated to:', normalizedRole);
      return;
    }

    setRole(normalizeRole(newRole));
  }, [syncSessionForUser]);

  // Update user data function
  const updateUser = useCallback((userData: UserData) => {
    const currentUser = userRef.current;
    if (currentUser) {
      const normalizedUser = normalizeApiUser(userData, currentUser);
      // Keep the role if not provided in userData
      if (!userData.role) {
        normalizedUser.role = currentUser.role;
      }
      const normalizedRole = normalizeRole(normalizedUser.role);
      normalizedUser.role = normalizedRole;

      // Store updated user data in localStorage
      localStorage.setItem('user', JSON.stringify(normalizedUser));
      setUser(normalizedUser);
      setRole(normalizedRole);
      syncSessionForUser(normalizedUser, normalizedRole);
      console.log('User data updated');
    }
  }, [syncSessionForUser]);

  // Context value
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const token = getStoredAuthToken();
    const fingerprint = buildAuthFingerprint({
      user,
      role,
      isAuthenticated,
      token,
      originalUserId: isImpersonating ? originalUser?.id ?? null : null,
    });

    sessionStorage.setItem(AUTH_SESSION_FINGERPRINT_KEY, fingerprint);
  }, [isAuthenticated, isImpersonating, originalUser?.id, role, user]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const ensureFreshAuthState = () => {
      // Hydration writes state after reading storage. A focus event in that gap
      // must not compare the initial guest state with a valid persisted session.
      if (isLoading || uploadSessionChangedRef.current) return;

      const memoryToken = session?.accessToken ?? getStoredAuthToken();
      const memoryUserId = user?.id ? String(user.id) : null;
      const memoryOriginalId = isImpersonating ? originalUser?.id ?? null : null;
      const inMemoryFingerprint = buildAuthFingerprint({
        user,
        role,
        isAuthenticated,
        token: memoryToken,
        originalUserId: memoryOriginalId,
      });
      const persistedFingerprint = getPersistedAuthFingerprint();
      if (inMemoryFingerprint === persistedFingerprint) {
        return;
      }

      const persistedToken = getStoredAuthToken();
      const storedUserRaw = localStorage.getItem('user');
      let persistedUser: UserData | null = null;
      try {
        persistedUser = storedUserRaw ? normalizeApiUser(JSON.parse(storedUserRaw)) : null;
      } catch {
        persistedUser = null;
      }
      const persistedUserId = persistedUser?.id ? String(persistedUser.id) : null;
      const persistedOriginalId = getOriginalUserIdFromStorage();
      const persistedRole = persistedUser ? normalizeRole(persistedUser.role) : 'client';

      // Storage still has a session: rehydrate in place. Dual /dashboard tabs used to
      // window.location.reload() on any fingerprint drift (e.g. session token briefly
      // null while localStorage still had the JWT), ping-ponging ~1 req/s of
      // /api/user + /api/ip-location for verified clients with no verification 403s.
      if (persistedToken && persistedUserId && persistedUser) {
        if (hasUploadsProtectedFromNavigation() && memoryUserId && memoryUserId !== persistedUserId) {
          uploadSessionChangedRef.current = true;
          impersonationEpochRef.current += 1;
          refreshAbortRef.current?.abort();
          refreshAbortRef.current = null;
          stopUploadsForAuthChange();
          setUploadSessionChanged(true);
          trackTelemetryBlocker('upload_auth_changed', 'Uploads stopped after sign-in changed in another tab.', { source: 'auth_session_sync' });
          return;
        }

        // Rehydrate without reload. Avoid setState when already aligned to prevent
        // focus/storage soft-sync from thrashing renders (still no network).
        const originalAligned = String(memoryOriginalId || '') === String(persistedOriginalId || '');
        const sessionAligned = Boolean(session?.accessToken) && isAuthenticated
          && memoryUserId === persistedUserId
          && role === persistedRole
          && originalAligned;
        if (sessionAligned) {
          return;
        }

        setUser(persistedUser);
        setRole(persistedRole);
        setIsAuthenticated(true);
        setSession(buildSession(persistedToken, persistedUser, persistedRole));
        if (persistedOriginalId) {
          const rawOriginal = localStorage.getItem('originalUser');
          if (rawOriginal) {
            try {
              setOriginalUser(normalizeApiUser(JSON.parse(rawOriginal)));
              setIsImpersonating(true);
            } catch {
              setOriginalUser(null);
              setIsImpersonating(false);
            }
          }
        } else if (isImpersonating || originalUserRef.current) {
          setOriginalUser(null);
          setIsImpersonating(false);
        }
        return;
      }

      // Signed out in another tab.
      if (!persistedToken && memoryUserId) {
        if (hasUploadsProtectedFromNavigation()) {
          uploadSessionChangedRef.current = true;
          stopUploadsForAuthChange();
          setUploadSessionChanged(true);
          trackTelemetryBlocker('upload_auth_changed', 'Uploads stopped after sign-in changed in another tab.', { source: 'auth_session_sync' });
          return;
        }
        clearStoredAuth();
        setUser(null);
        setOriginalUser(null);
        setIsImpersonating(false);
        setIsAuthenticated(false);
        setRole('client');
        setSession(null);
        return;
      }
    };

    const handlePageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      ensureFreshAuthState();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      ensureFreshAuthState();
    };
    const handleStorageChange = (event: StorageEvent) => {
      if (event.storageArea && event.storageArea !== localStorage) return;
      if (event.key === null || ['user', 'authToken', 'token', 'access_token', 'originalUser'].includes(event.key)) {
        ensureFreshAuthState();
      }
    };

    window.addEventListener('pageshow', handlePageShow);
    window.addEventListener('focus', ensureFreshAuthState);
    window.addEventListener('storage', handleStorageChange);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('pageshow', handlePageShow);
      window.removeEventListener('focus', ensureFreshAuthState);
      window.removeEventListener('storage', handleStorageChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [clearStoredAuth, isAuthenticated, isImpersonating, isLoading, originalUser?.id, role, session?.accessToken, uploadSessionChanged, user]);

  const contextValue = useMemo<AuthContextType>(() => ({
      user,
      isAuthenticated,
      isLoading,
      role,
      session,
      login,
      logout,
      setUserRole,
      setUser: updateUser,
      impersonate,
      stopImpersonating,
      isImpersonating,
      originalUser,
    }), [
      impersonate,
      isAuthenticated,
      isImpersonating,
      isLoading,
      login,
      logout,
      originalUser,
      role,
      session,
      setUserRole,
      stopImpersonating,
      updateUser,
      user,
    ]);

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
      <AlertDialog open={uploadSessionChanged}>
        <AlertDialogContent onEscapeKeyDown={(event) => event.preventDefault()}>
          <AlertDialogHeader>
            <AlertDialogTitle>Your sign-in changed</AlertDialogTitle>
            <AlertDialogDescription>
              Your sign-in changed in another tab. Uploads have been stopped to keep files with the correct account.
              Files already saved are kept. Reload to continue with your current sign-in.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction disabled={uploadsProtected} onClick={() => window.location.reload()}>
              {uploadsProtected ? 'Stopping uploads…' : 'Reload to continue'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AuthContext.Provider>
  );
};
