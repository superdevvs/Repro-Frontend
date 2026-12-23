import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { resolveIpLocation } from '@/utils/ipLocationClient';
import { SearchIcon, SunIcon, MoonIcon, CloudIcon, HomeIcon, HistoryIcon, CalendarIcon, BarChart3Icon, Settings2Icon, Sparkles, MessageSquare } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { getAvatarUrl } from '@/utils/defaultAvatars';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuth } from '@/components/auth/AuthProvider';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTheme } from '@/hooks/useTheme';
import { getWeatherByCoordinates, WeatherInfo } from '@/services/weatherService';
import { subscribeToWeatherProvider } from '@/state/weatherProviderStore';
import { useUserPreferences } from '@/contexts/UserPreferencesContext';
import { NotificationCenter } from '@/components/notifications/NotificationCenter';
import { withApiBase } from '@/config/env';
import { cn } from '@/lib/utils';
import { GlobalCommandBar } from '@/components/search/GlobalCommandBar';
import { useContextualSearch } from '@/components/search/searchContext';
import { RobbieInsightStrip } from '@/components/ai/RobbieInsightStrip';
// Inside /crm the strip shows CRM insights and opens Robbie's side panel.
const CrmRobbieStrip = React.lazy(() => import('@/features/crm/robbie/CrmRobbieStrip'));
import { usePermission } from '@/hooks/usePermission';
import { usesSettingsOnlyAccount } from '@/pages/profileNavigation';
import { MESSAGING_SUPPORT_URL } from '@/pages/messaging/messagingSupport';
import { canUseListingStudio, listingStudioIsExternal, listingStudioHref } from '@/utils/listingStudio';
import { useMediaQuery } from '@/hooks/use-media-query';

const DEFAULT_WEATHER_COORDS = { lat: 23.3026, lon: 85.3219 };
const DEFAULT_WEATHER_LABEL = 'Hatia, JH';
const BROWSER_LOCATION_KEY = 'dashboard.browserLocation.v1';
const IP_LOCATION_KEY = 'dashboard.ipLocation.v7';
const IP_LOCATION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
type WeatherCoordSource = 'browser' | 'ip' | 'default';
type IpLocation = {
  lat: number;
  lon: number;
  label?: string | null;
  postalCode?: string | null;
  countryCode?: string | null;
};

const readCachedLocation = (storageKey: string) => {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem(storageKey);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as {
      lat?: number;
      lon?: number;
      ts?: number;
      label?: string | null;
      postalCode?: string | null;
      countryCode?: string | null;
    };
    if (
      typeof parsed.lat === 'number' &&
      typeof parsed.lon === 'number' &&
      typeof parsed.ts === 'number' &&
      Date.now() - parsed.ts < IP_LOCATION_TTL_MS
    ) {
      return {
        lat: parsed.lat,
        lon: parsed.lon,
        label: typeof parsed.label === 'string' ? parsed.label : null,
        postalCode: typeof parsed.postalCode === 'string' ? parsed.postalCode : null,
        countryCode: typeof parsed.countryCode === 'string' ? parsed.countryCode : null,
      };
    }
  } catch {
    // ignore parse errors
  }
  return null;
};

const readCachedBrowserLocation = () => readCachedLocation(BROWSER_LOCATION_KEY);

const readCachedIpLocation = () => {
  const cached = readCachedLocation(IP_LOCATION_KEY);
  return cached ? normalizeWeatherLocation(cached) : null;
};

const cacheLocation = (storageKey: string, coords: IpLocation) => {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(
    storageKey,
    JSON.stringify({ ...coords, ts: Date.now() })
  );
};

const cacheBrowserLocation = (coords: IpLocation) => cacheLocation(BROWSER_LOCATION_KEY, coords);

const cacheIpLocation = (coords: IpLocation) => cacheLocation(IP_LOCATION_KEY, coords);

const buildIpLocationLabel = (city?: string | null, region?: string | null) => {
  const parts = [city, region].filter((part): part is string => Boolean(part && part.trim()));
  return parts.length > 0 ? parts.join(', ') : null;
};

const normalizeWeatherLocation = (location: IpLocation): IpLocation => {
  const label = location.label?.toLowerCase() ?? '';
  const isNamkumArea = label.includes('namkum');
  const isNearHatia = Math.abs(location.lat - DEFAULT_WEATHER_COORDS.lat) <= 0.12
    && Math.abs(location.lon - DEFAULT_WEATHER_COORDS.lon) <= 0.12;

  if (!isNamkumArea && !isNearHatia) {
    return location;
  }

  return {
    ...location,
    lat: DEFAULT_WEATHER_COORDS.lat,
    lon: DEFAULT_WEATHER_COORDS.lon,
    label: DEFAULT_WEATHER_LABEL,
  };
};

const refineLocationHint = async (location: IpLocation, signal?: AbortSignal): Promise<IpLocation> => {
  try {
    const params = new URLSearchParams();
    params.set('latitude', String(location.lat));
    params.set('longitude', String(location.lon));
    if (location.postalCode) params.set('postalCode', location.postalCode);
    if (location.countryCode) params.set('countryCode', location.countryCode);
    if (location.label) {
      const [city, region] = location.label.split(',').map((part) => part.trim()).filter(Boolean);
      if (city) params.set('city', city);
      if (region) params.set('region', region);
    }

    const response = await fetch(withApiBase(`/api/ip-location?${params.toString()}`), { signal });
    if (!response.ok) {
      return location;
    }

    const payload = await response.json();
    const data = payload?.data;

    if (
      data &&
      typeof data.latitude === 'number' &&
      typeof data.longitude === 'number'
    ) {
      return normalizeWeatherLocation({
        lat: data.latitude,
        lon: data.longitude,
        label:
          (typeof data.location === 'string' && data.location.trim())
            ? data.location.trim()
            : location.label,
        postalCode: typeof data.postalCode === 'string' ? data.postalCode : location.postalCode ?? null,
        countryCode: location.countryCode ?? null,
      });
    }
  } catch {
    // ignore refinement failures and use the original location
  }

  return normalizeWeatherLocation(location);
};

const normalizeApiLocation = (data: Record<string, unknown>): IpLocation | null => {
  if (
    typeof data.latitude !== 'number' ||
    typeof data.longitude !== 'number'
  ) {
    return null;
  }

  return normalizeWeatherLocation({
    lat: data.latitude,
    lon: data.longitude,
    label:
      (typeof data.location === 'string' && data.location.trim())
        ? data.location.trim()
        : null,
    postalCode: typeof data.postalCode === 'string' ? data.postalCode : null,
    countryCode: typeof data.countryCode === 'string' ? data.countryCode : null,
  });
};


const resolveInitialWeatherState = () => {
  const cachedIpCoords = readCachedIpLocation();
  if (cachedIpCoords) {
    return { coords: cachedIpCoords, source: 'ip' as const, label: cachedIpCoords.label ?? null };
  }

  return { coords: DEFAULT_WEATHER_COORDS, source: 'default' as const, label: null };
};

export function Navbar() {
  const { user, logout, role } = useAuth();
  const { can } = usePermission();
  const navigate = useNavigate();
  const location = useLocation();
  const { pathname } = location;
  const initialWeatherState = useMemo(() => resolveInitialWeatherState(), []);
  const { theme, setTheme } = useTheme();
  const [weather, setWeather] = useState<WeatherInfo | null>(null);
  const [providerVersion, setProviderVersion] = useState(0);
  const [weatherCoords, setWeatherCoords] = useState(initialWeatherState.coords);
  const [weatherCoordSource, setWeatherCoordSource] = useState<WeatherCoordSource>(
    initialWeatherState.source,
  );
  const weatherCoordSourceRef = useRef<WeatherCoordSource>(initialWeatherState.source);
  const [weatherLocationLabelOverride, setWeatherLocationLabelOverride] = useState<string | null>(
    initialWeatherState.label,
  );
  const { formatTemperature } = useUserPreferences();
  const [commandOpen, setCommandOpen] = useState(false);
  const contextualSearch = useContextualSearch();
  const searchPlaceholder = contextualSearch?.enabled
    ? `Search ${contextualSearch.adapter?.label.toLowerCase() ?? 'everywhere'}…`
    : 'Search...';
  const weatherLocationLabel = useMemo(() => {
    if (weatherCoordSource === 'default') {
      return null;
    }

    return weatherLocationLabelOverride || weather?.location || null;
  }, [weatherLocationLabelOverride, weather?.location, weatherCoordSource]);

  // Allow client users to create new shoots
  const canBookShoot = can('book-shoot', 'create');
  
  // Photographers and editors get simplified nav with menu in top bar
  const isSimplifiedLayout = role === 'photographer' || role === 'editor';
  const showRobbieStrip = role !== 'photographer' && role !== 'editor';
  const isCrmRoute = location.pathname === '/crm' || location.pathname.startsWith('/crm/');
  const robbieStripViewport = useMediaQuery('(min-width: 1024px)');

  useEffect(() => {
    const unsubscribe = subscribeToWeatherProvider(() => {
      setProviderVersion((version) => version + 1);
    });
    return () => {
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    weatherCoordSourceRef.current = weatherCoordSource;
  }, [weatherCoordSource]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    const loadWeather = async () => {
      try {
        const info = await getWeatherByCoordinates(
          weatherCoords.lat,
          weatherCoords.lon,
          null,
          controller.signal,
        );
        if (!cancelled) {
          setWeather(info);
        }
      } catch {
        // silently ignore
      }
    };

    // Defer weather fetch until the browser is idle so it never competes with
    // high-priority dashboard requests (user, shoots, notifications, permissions).
    const win = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (handle: number) => void;
    };

    let idleHandle: number | null = null;
    let timeoutHandle: number | null = null;

    if (typeof win.requestIdleCallback === 'function') {
      idleHandle = win.requestIdleCallback(() => {
        if (!cancelled) loadWeather();
      }, { timeout: 5000 });
    } else {
      timeoutHandle = window.setTimeout(() => {
        if (!cancelled) loadWeather();
      }, 2000);
    }

    return () => {
      cancelled = true;
      controller.abort();
      if (idleHandle !== null && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleHandle);
      }
      if (timeoutHandle !== null) {
        window.clearTimeout(timeoutHandle);
      }
    };
  }, [providerVersion, weatherCoords.lat, weatherCoords.lon]);

  const sourcePriority = useMemo<Record<WeatherCoordSource, number>>(() => ({
    default: 0,
    ip: 1,
    browser: 2,
  }), []);

  const applyWeatherCoords = useCallback((coords: IpLocation, source: Exclude<WeatherCoordSource, 'default'>) => {
    if (sourcePriority[source] < sourcePriority[weatherCoordSourceRef.current]) {
      return;
    }

    weatherCoordSourceRef.current = source;
    setWeatherCoords(coords);
    setWeatherCoordSource(source);
    setWeatherLocationLabelOverride(coords.label ?? null);

    if (source === 'browser') {
      cacheBrowserLocation(coords);
    } else {
      cacheIpLocation(coords);
    }
  }, [sourcePriority]);

  // Prefer IP-based location (no prompt). Falls back to stored/default.
  // resolveIpLocation skips network on fresh cache, dedupes in-flight, and backs off on 429.
  useEffect(() => {
    const cachedIp = readCachedIpLocation();
    if (cachedIp) {
      applyWeatherCoords(cachedIp, 'ip');
    }

    let cancelled = false;
    resolveIpLocation()
      .then((coords) => {
        if (cancelled) return;
        if (coords) {
          applyWeatherCoords(coords, 'ip');
        } else if (!cachedIp && weatherCoordSourceRef.current === 'default') {
          setWeatherLocationLabelOverride(null);
        }
      })
      .catch(() => {
        // ignore IP lookup failures
      });

    return () => {
      cancelled = true;
    };
  }, [applyWeatherCoords]);

  const requestPreciseWeatherLocation = useCallback(() => {
    const cachedBrowser = readCachedBrowserLocation();
    if (cachedBrowser) {
      applyWeatherCoords(cachedBrowser, 'browser');
      return;
    }

    if (typeof window === 'undefined' || !navigator.geolocation) {
      return;
    }

    const controller = new AbortController();

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const coords: IpLocation = {
          lat: position.coords.latitude,
          lon: position.coords.longitude,
        };

        const refined = await refineLocationHint(coords, controller.signal);
        applyWeatherCoords(refined, 'browser');
      },
      () => {
        // Keep the current IP-based weather if the user declines or location is unavailable.
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 5 * 60 * 1000,
      },
    );
  }, [applyWeatherCoords]);

  const toggleTheme = () => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  };

  // Photographer/Editor nav items (availability only for photographers)
  const simplifiedNavItems = [
    { to: '/dashboard', icon: HomeIcon, label: 'Dashboard' },
    { to: '/shoot-history', icon: HistoryIcon, label: 'Shoot History' },
    { to: '/accounting', icon: BarChart3Icon, label: 'Earnings' },
    ...(role === 'photographer'
      ? [{ to: '/availability', icon: CalendarIcon, label: 'Availability' }]
      : []),
    { to: '/settings', icon: Settings2Icon, label: 'Settings' },
    ...(isSimplifiedLayout && can('support', 'view')
      ? [{ to: MESSAGING_SUPPORT_URL, icon: MessageSquare, label: 'Messaging' }]
      : []),
    ...(isSimplifiedLayout && canUseListingStudio(role, user?.secondary_roles)
      ? [{ to: listingStudioHref(location, user?.role ?? role, user?.secondary_roles), icon: Sparkles, label: 'Marketing Studio', external: listingStudioIsExternal(role, user?.secondary_roles) }]
      : []),
  ];

  return (
    <div className={cn('w-full', isCrmRoute ? 'bg-secondary dark:bg-background' : 'bg-background')}>
      <div className="flex h-16 items-center justify-between gap-2 px-4 sm:gap-4">
        <div
          className={cn(
            'flex min-w-0 flex-1 items-center gap-2 pl-0 sm:gap-4 sm:pl-4',
            isSimplifiedLayout ? 'lg:flex-[1.25]' : 'lg:flex-initial',
          )}
        >
        {/* Logo for simplified layout (photographer/editor) */}
        {isSimplifiedLayout && (
          <div className="flex min-w-0 items-center gap-3 xl:gap-6">
            {/* Dark logo for light mode */}
            <img 
              src="/Repro HQ dark.png" 
              alt="REPRO-HQ" 
              className="h-7 shrink-0 cursor-pointer dark:hidden sm:h-8" 
              onClick={() => navigate('/dashboard')}
            />
            {/* Light logo for dark mode */}
            <img 
              src="/REPRO-HQ.png" 
              alt="REPRO-HQ" 
              className="hidden h-7 shrink-0 cursor-pointer dark:block sm:h-8" 
              onClick={() => navigate('/dashboard')}
            />
            {/* Nav menu items — icon-only until xl so tablets do not overflow */}
            <nav className="hidden lg:flex min-w-0 items-center gap-0.5">
              {simplifiedNavItems.map((item) => (
                <Button
                  key={item.to}
                  variant="ghost"
                  size="sm"
                  aria-label={item.label}
                  className={cn(
                    'h-9 shrink-0 px-2 text-sm font-medium xl:px-3',
                    pathname === item.to || pathname.startsWith(item.to + '/') || (item.to === MESSAGING_SUPPORT_URL && pathname.startsWith('/messaging/')) || (role === 'photographer' && item.to === '/settings' && pathname === '/photographer-account')
                      ? 'bg-secondary text-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                  asChild={'external' in item && item.external}
                  onClick={'external' in item && item.external ? undefined : () => navigate(item.to)}
                >
                  {'external' in item && item.external ? (
                    <a href={item.to} target="_blank" rel="noopener noreferrer">
                      <item.icon className="h-4 w-4 xl:mr-2" />
                      <span className="hidden xl:inline">{item.label}</span>
                    </a>
                  ) : <>
                    <item.icon className="h-4 w-4 xl:mr-2" />
                    <span className="hidden xl:inline">{item.label}</span>
                  </>}
                </Button>
              ))}
            </nav>
          </div>
        )}
        
        {/* Standard layout - Book shoot button and search */}
        {!isSimplifiedLayout && (
          <>
            {canBookShoot && (
              <Button 
                variant="default" 
                size="sm" 
                className="relative mr-2 flex h-10 w-10 shrink-0 items-center justify-center bg-transparent p-0 shadow-none hover:bg-transparent hover:shadow-none md:hidden"
                onClick={() => navigate('/book-shoot')}
              >
                <img src="/REPRO-HQ-icon.png" alt="" aria-hidden="true" className="h-9 w-9 object-contain" />
                <span className="sr-only">New Shoot</span>
              </Button>
            )}
          
            <div className="relative grid w-max min-w-0 max-w-full items-center">
              <span aria-hidden="true" className="invisible h-10 whitespace-pre pl-9 pr-3 text-base md:text-sm">{searchPlaceholder}</span>
              <SearchIcon className="absolute left-3 h-4 w-4 text-muted-foreground" />
              <Input
                type="search"
                placeholder={searchPlaceholder}
                value={contextualSearch?.enabled ? contextualSearch.adapter?.query ?? '' : ''}
                aria-label={contextualSearch?.enabled ? `Search ${contextualSearch.adapter?.label ?? 'everywhere'}` : 'Search'}
                className="absolute inset-0 min-w-0 pl-9 bg-transparent border-0 shadow-none focus-visible:ring-primary/20 [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
                readOnly
                onClick={() => setCommandOpen(true)}
                onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setCommandOpen(true); } }}
              />
            </div>
            <GlobalCommandBar open={commandOpen} onOpenChange={setCommandOpen} />
          </>
        )}
        {isSimplifiedLayout && contextualSearch?.enabled && <>
          <Button variant="ghost" size="icon" aria-label={`Search ${contextualSearch.adapter?.label ?? 'everywhere'}`} onClick={() => setCommandOpen(true)}><SearchIcon className="h-4 w-4" /></Button>
          <GlobalCommandBar open={commandOpen} onOpenChange={setCommandOpen} />
        </>}
        </div>

        {/* Hide Robbie strip for photographer and editor roles */}
        {showRobbieStrip && (
          <div className="hidden min-w-0 flex-1 items-center lg:flex">
            <div className="h-8 w-px shrink-0 bg-border/60" />
            {robbieStripViewport && (isCrmRoute
              ? <React.Suspense fallback={null}><CrmRobbieStrip className="min-w-0 flex-1" /></React.Suspense>
              : <RobbieInsightStrip
              role={role}
              className="min-w-0 flex-1 border-0 shadow-none px-4 py-1.5 rounded-xl"
            />)}
          </div>
        )}
      
        <div className="flex shrink-0 items-center gap-2 sm:gap-4">
        {showRobbieStrip && (
          <div className="hidden sm:block h-8 w-px shrink-0 bg-border/60" />
        )}
        {/* Weather Info */}
        {weather && (
          <button
            type="button"
            onClick={requestPreciseWeatherLocation}
            className={cn(
              'hidden items-center gap-2 text-sm text-muted-foreground leading-none rounded-md px-2 py-1 transition-colors hover:bg-accent hover:text-foreground',
              isSimplifiedLayout ? 'xl:flex' : 'lg:flex',
            )}
            title="Click to use your exact location"
          >
            {weatherLocationLabel && <span className="shrink-0">{weatherLocationLabel}</span>}
            {weatherLocationLabel && <span className="shrink-0 text-muted-foreground/60">·</span>}
            <CloudIcon className="h-4 w-4 shrink-0" />
            <div className="flex items-center gap-1.5 min-w-0 leading-none">
              <span className="shrink-0">
                {typeof weather.temperatureC === 'number'
                  ? formatTemperature(weather.temperatureC, weather.temperatureF)
                  : weather.temperature || '--°'}
              </span>
              {weather.description && (
                <>
                  <span className="shrink-0 text-muted-foreground/60">·</span>
                  <span className="truncate">{weather.description}</span>
                </>
              )}
            </div>
          </button>
        )}
        
        {/* Theme Toggle */}
        <Button 
          variant="ghost" 
          size="icon" 
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
        >
          {theme === 'dark' ? (
            <SunIcon className="h-5 w-5" />
          ) : (
            <MoonIcon className="h-5 w-5" />
          )}
        </Button>
        
        <NotificationCenter />
        
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="relative h-8 w-8 rounded-full" aria-label="Open account menu">
              <Avatar className="h-8 w-8">
                <AvatarImage src={getAvatarUrl(user?.avatar, user?.role, user?.gender, user?.id)} alt={user?.name} />
                <AvatarFallback>{user?.name?.charAt(0)}</AvatarFallback>
              </Avatar>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>My Account</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {isSimplifiedLayout && can('support', 'view') && (
              <DropdownMenuItem className="lg:hidden" onClick={() => navigate(MESSAGING_SUPPORT_URL)}>
                Messaging
              </DropdownMenuItem>
            )}
            {!usesSettingsOnlyAccount(role) && (
              <DropdownMenuItem onClick={() => navigate('/profile')}>
                Profile
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => navigate('/settings')}>
              Settings
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={logout}>
              Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        </div>
      </div>
    </div>
  );
}
