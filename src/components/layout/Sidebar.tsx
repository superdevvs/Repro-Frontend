import { LISTING_STUDIO_CLIENT_PATH } from '@/config/listingStudio';

import { useState, useEffect, useRef, type MouseEvent, type PointerEvent } from 'react';
import { useLocation } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { useIsMobile } from '@/hooks/use-mobile';
import { useMediaQuery } from '@/hooks/use-media-query';
import { useAuth } from '@/components/auth/AuthProvider';
import { motion } from 'framer-motion';
import MobileMenu from './MobileMenu';
import { ScrollArea } from '@/components/ui/scroll-area';
import { SidebarHeader } from './sidebar/SidebarHeader';
import { SidebarLinks } from './sidebar/SidebarLinks';
import { SidebarFooter } from './sidebar/SidebarFooter';
import { StudioCreditCard } from './sidebar/StudioCreditCard';
import { OldDashboardLink } from './OldDashboardLink';
import { canViewOldDashboard } from '@/config/oldDashboard';

const SMALL_DESKTOP_BREAKPOINT = 1220;
const SIDEBAR_COLLAPSED_STORAGE_KEY = 'repro.sidebar.collapsed';

interface SidebarProps {
  className?: string;
}

export function Sidebar({ className }: SidebarProps) {
  const isMobile = useIsMobile();
  const isTouchViewport = useMediaQuery('(hover: none) and (pointer: coarse)');
  const location = useLocation();
  const sidebarRef = useRef<HTMLDivElement>(null);
  const [tabletExpanded, setTabletExpanded] = useState(false);
  const [studioExpanded, setStudioExpanded] = useState(false);
  const [isNarrowDesktop, setIsNarrowDesktop] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < SMALL_DESKTOP_BREAKPOINT,
  );
  const [manualCollapsedPref, setManualCollapsedPref] = useState<boolean | null>(() => {
    if (typeof window === 'undefined') return null;
    const stored = window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY);
    return stored === null ? null : stored === 'true';
  });
  const { role, logout, isImpersonating } = useAuth();

  // Track whether the viewport is below the small-desktop breakpoint.
  useEffect(() => {
    const mql = window.matchMedia(`(max-width: ${SMALL_DESKTOP_BREAKPOINT - 1}px)`);
    const handler = (event: MediaQueryListEvent | MediaQueryList) => {
      setIsNarrowDesktop(event.matches);
    };
    handler(mql);
    mql.addEventListener('change', handler);
    return () => mql.removeEventListener('change', handler);
  }, []);

  // Tablet expansion is temporary and must not overwrite the desktop preference.
  const isTabletNavigation = !isMobile && (isNarrowDesktop || isTouchViewport);
  const clientStudioEditor = !isTabletNavigation && role === 'client' && !isImpersonating && location.pathname === LISTING_STUDIO_CLIENT_PATH
    && (new URLSearchParams(location.search).has('order') || new URLSearchParams(location.search).get('edit') === '1');
  const isCollapsed = clientStudioEditor ? !studioExpanded : isTabletNavigation ? !tabletExpanded : (manualCollapsedPref ?? false);
  useEffect(() => { setStudioExpanded(false); }, [clientStudioEditor]);

  useEffect(() => {
    setTabletExpanded(false);
  }, [location.key, isTabletNavigation]);

  useEffect(() => {
    if (!isTabletNavigation || !tabletExpanded) return;
    const closeOutside = (event: globalThis.PointerEvent) => {
      if (event.target instanceof Node && !sidebarRef.current?.contains(event.target)) {
        setTabletExpanded(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setTabletExpanded(false);
      sidebarRef.current?.querySelector<HTMLButtonElement>('[data-sidebar-toggle]')?.focus();
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isTabletNavigation, tabletExpanded]);

  const getActivationControl = (event: MouseEvent<HTMLDivElement> | PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
    const control = event.target instanceof Element
      ? event.target.closest<HTMLElement>('a[href], button')
      : null;
    // Take tour must run on the first tap. Collapsed tablet sidebars otherwise
    // swallow that click and only expand the labels.
    if (!control || control.matches('[disabled], [aria-disabled="true"], [data-sidebar-toggle], [data-sidebar-disclosure], [data-onboarding-replay]')) return null;
    return control;
  };

  const revealOnFirstActivation = (event: MouseEvent<HTMLDivElement>) => {
    if (!isTabletNavigation || !isCollapsed || !getActivationControl(event)) return;
    event.preventDefault();
    event.stopPropagation();
    setTabletExpanded(true);
  };

  const collapseAfterActivation = (event: MouseEvent<HTMLDivElement>) => {
    if (isTabletNavigation && !isCollapsed && getActivationControl(event)) {
      setTabletExpanded(false);
    }
  };

  // For mobile devices, use the MobileMenu component
  if (isMobile) {
    return <MobileMenu />;
  }

  // Tablet toggles are transient; desktop toggles keep the saved preference.
  const toggleCollapse = () => {
    if (clientStudioEditor) { setStudioExpanded(value => !value); return; }
    if (isTabletNavigation) {
      setTabletExpanded(expanded => !expanded);
      return;
    }
    const next = !isCollapsed;
    setManualCollapsedPref(next);
    window.localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, String(next));
  };
  
  // Desktop sidebar
  return (
    <motion.div
      ref={sidebarRef}
      data-testid="application-sidebar"
      data-state={isCollapsed ? 'collapsed' : 'expanded'}
      onClickCapture={revealOnFirstActivation}
      onClick={collapseAfterActivation}
      onPointerDownCapture={event => {
        // Revealing labels must not preview a destination that was not selected.
        if (isTabletNavigation && isCollapsed && getActivationControl(event)) event.stopPropagation();
      }}
      initial={false}
      animate={{
        width: isCollapsed ? 80 : 210,
      }}
      transition={{ duration: 0.2, ease: 'easeInOut' }}
      className={cn(
        'group bg-background p-3 py-4 relative hidden max-w-[176px] shrink-0 md:block min-[1600px]:max-w-none',
        !isCollapsed && 'px-1.5 min-[1600px]:px-3',
        isCollapsed && 'items-center',
        className
      )}
    >
      <div id="application-sidebar-content" className="flex h-full flex-col">
        <SidebarHeader isCollapsed={isCollapsed} />
        
        <ScrollArea className="flex-1 overflow-auto">
          <SidebarLinks isCollapsed={isCollapsed} role={role} />
        </ScrollArea>
        
        <StudioCreditCard isCollapsed={isCollapsed} />
        <SidebarFooter isCollapsed={isCollapsed} logout={logout} onToggleCollapse={toggleCollapse} />
        {canViewOldDashboard(role) && (
          <div className="mt-2">
            <OldDashboardLink placement="sidebar" isCollapsed={isCollapsed} />
          </div>
        )}
      </div>
    </motion.div>
  );
}
