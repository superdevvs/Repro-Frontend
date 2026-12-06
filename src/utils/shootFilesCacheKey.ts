import type { ShootData } from '@/types/shoots';
import { getShootServiceItems } from './shootServiceItems';

export function getShootFilesCacheKey(shoot: ShootData) {
  return [
    shoot.payment?.paymentStatus ?? 'unknown',
    shoot.payment?.totalPaid ?? shoot.totalPaid ?? 0,
    shoot.updatedAt ?? '',
    getShootServiceItems(shoot).map(item => [
      item.id, item.shootServiceId ?? '', item.workflowStatus ?? '',
      item.deliveryStatus ?? '', item.paymentStatus ?? '', item.isUnlockedForDelivery ? '1' : '0',
    ].join('|')).join(';'),
  ].join(':');
}
