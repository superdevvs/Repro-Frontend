import { useEffect } from 'react';
import { retainPrivateChannel } from '@/realtime/retainPrivateChannel';
import { getEchoClient, isRealtimeEnabled } from '@/realtime/echoClient';
import { getNotificationChannelForRole } from '@/utils/notificationRole';

export interface ShootActivityEvent {
  id: string;
  shootId: number;
  activityType: string;
  message: string;
  address?: string;
  clientName?: string;
  photographerName?: string;
  status?: string;
  metadata?: Record<string, unknown>;
  userId?: number;
  timestamp: string;
}

export type UserRole =
  | 'admin'
  | 'superadmin'
  | 'editing_manager'
  | 'salesRep'
  | 'client'
  | 'photographer'
  | 'editor';

type ShootRealtimeOptions = {
  shootId?: number | null;
  userRole?: UserRole | string | null;
  userId?: string | number | null;
  onGalleryChanged?: (shootId: number) => void;
  onActivity?: (activity: ShootActivityEvent) => void;
};

export const useShootRealtime = ({ shootId, userRole, userId, onActivity, onGalleryChanged }: ShootRealtimeOptions) => {
  useEffect(() => {
    let isMounted = true;
    let notificationChannel: ReturnType<NonNullable<typeof window.Echo>['private']> | null = null;
    let releaseShoot: (() => void) | undefined;

    const bindHandlers = async () => {
      if (!isRealtimeEnabled()) return;
      const echo = await getEchoClient();
      if (!echo || !isMounted) return;

      // Subscribe to the appropriate notification channel based on user role
      const channelName = getNotificationChannelForRole(userRole, userId);
      if (channelName) {
        notificationChannel = echo.private(channelName);
        notificationChannel.listen('.ShootActivity', (event: ShootActivityEvent) => {
          onActivity?.(event);
        });
      }

      // Optionally listen to a specific shoot channel (for shoot detail pages)
      if (shootId) {
        const { channel, release } = retainPrivateChannel(echo, `shoot.${shootId}`);
        const galleryChanged = (event: { shootId: number }) => {
          if (Number(event.shootId) === shootId) onGalleryChanged?.(shootId);
        };
        if (onActivity) channel.listen('.ShootActivity', onActivity);
        if (onGalleryChanged) channel.listen('.ShootGalleryChanged', galleryChanged);
        releaseShoot = () => {
          if (onActivity) channel.stopListening('.ShootActivity', onActivity);
          if (onGalleryChanged) channel.stopListening('.ShootGalleryChanged', galleryChanged);
          release();
        };
      }
    };

    bindHandlers();

    return () => {
      isMounted = false;
      notificationChannel?.stopListening('.ShootActivity');
      notificationChannel?.unsubscribe();
      releaseShoot?.();
    };
  }, [shootId, userRole, userId, onActivity, onGalleryChanged]);
};
