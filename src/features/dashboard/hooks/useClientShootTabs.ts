import { useState } from 'react';
import { getShootServiceItems } from '@/utils/shootServiceItems';
import type { ClientMyShootsProps } from '../types';

export function useClientShootTabs(ready: boolean, scheduled: number, delivered: number) {
  const [selectedTab, setClientShootsTab] = useState<ClientMyShootsProps['activeTab']>();
  const showDelivered = ready && scheduled === 0 && delivered > 0;
  const clientShootsTab = selectedTab ?? (showDelivered ? 'completed' : 'upcoming');
  return { clientShootsTab, setClientShootsTab, showDelivered };
}

// Partial deliveries appear in Delivered even while a separate service is scheduled.
export function hasPendingVisit(shoot: Parameters<typeof getShootServiceItems>[0], now = Date.now()) {
  return getShootServiceItems(shoot).some(service =>
    !!service.scheduledAt && Date.parse(service.scheduledAt) > now &&
    !['completed', 'delivered', 'canceled', 'cancelled'].includes((service.workflowStatus || '').toLowerCase()) &&
    !['ready', 'delivered'].includes((service.deliveryStatus || '').toLowerCase())
  );
}
