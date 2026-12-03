import { useEffect, useRef, useState } from 'react';
import { useUnitSelection } from '@/features/shoot-units/useShootUnitScope';
import type { ShootData } from '@/types/shoots';
import type { ShootDetailsTabId } from '../modal/shootDetailsTypes';

export function useOpenShootMlsVideoLinks(shoot: ShootData | null, toursActive: boolean, showTours: () => void) {
  const { setActiveUnitId } = useUnitSelection(shoot ?? undefined);
  const tourPanelRef = useRef<HTMLDivElement>(null);
  const [target, setTarget] = useState<{ shootId: string; rowId: string } | null>(null);
  const shootId = String(shoot?.id ?? '');

  const openVideoLinks = (unitId: number | null) => {
    if (unitId !== null) setActiveUnitId(String(unitId));
    showTours();
    setTarget({ shootId, rowId: unitId === null ? 'mls-video-links' : `mls-video-links-${unitId}` });
  };

  useEffect(() => {
    const panel = tourPanelRef.current;
    if (!target) return;
    if (!toursActive || target.shootId !== shootId || !panel) {
      setTarget(null);
      return;
    }

    let frame = 0;
    const waitForRow = () => {
      const row = panel.querySelector<HTMLElement>(`[id="${target.rowId}"]`);
      if (!row) return;
      observer.disconnect();
      frame = window.requestAnimationFrame(() => {
        row.scrollIntoView?.({ block: 'nearest' });
        row.focus({ preventScroll: true });
        setTarget(null);
      });
    };
    const observer = new MutationObserver(waitForRow);
    observer.observe(panel, { childList: true, subtree: true });
    waitForRow();
    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(frame);
    };
  }, [shootId, target, toursActive]);

  return { openVideoLinks, tourPanelRef };
}

export function useShootDetailsModalTabs(
  shoot: ShootData | null, isOpen: boolean, initialTab: ShootDetailsTabId,
  visibleTabs: Array<{ id: ShootDetailsTabId; disabled?: boolean }>,
) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [showTourAnalytics, setShowTourAnalytics] = useState(false);

  useEffect(() => {
    if (isOpen) setActiveTab(initialTab);
  }, [isOpen, initialTab]);

  const handleTabChange = (value: string) => {
    if (visibleTabs.find(tab => tab.id === value)?.disabled) return;
    setActiveTab(value as ShootDetailsTabId);
    if (value !== 'tours') setShowTourAnalytics(false);
  };
  const { openVideoLinks, tourPanelRef } = useOpenShootMlsVideoLinks(shoot, isOpen && activeTab === 'tours', () => {
    setShowTourAnalytics(false);
    handleTabChange('tours');
  });

  return { activeTab, setActiveTab, handleTabChange, showTourAnalytics, setShowTourAnalytics, openVideoLinks, tourPanelRef };
}
