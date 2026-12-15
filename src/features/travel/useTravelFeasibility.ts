import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { API_BASE_URL } from '@/config/env';
import { readTravelFeasibility, type ScheduleAdjustment, type TravelConfirmation, type TravelFeasibility, type TravelPayload } from './types';
import { getShootSchedule } from '@/utils/shootSchedule';
import type { ScheduleChange } from './daySchedule';
import { canConfirmTravelException, canConfirmWorkingHoursException, useTravelSaveConfirmation } from './useTravelSaveConfirmation';
import { useForceSaveConfirmation } from './useForceSaveConfirmation';
import type { ForceSaveChange } from './forceSaveChanges';
import { BookingValidationError, isBookingValidation, travelRequestError } from './travelRequestError';

/** One preview for the selected itinerary, never one Routes lookup per time option. */
export function useTravelFeasibility({ payload: originalPayload, requestedOnly = false, onScheduleChange, initialNotifications, onNotificationsChange, notificationsSupported = Boolean(onScheduleChange) }: { payload: TravelPayload | null; requestedOnly?: boolean; onScheduleChange?: (change: ScheduleChange) => void; notificationsSupported?: boolean; initialNotifications?: { client: boolean; photographer: boolean }; onNotificationsChange?: (value: { client: boolean; photographer: boolean }) => void }) {
  const itinerary = originalPayload?.service_items ?? originalPayload?.service_lines;
  const scope = JSON.stringify([originalPayload?.shoot_id, originalPayload?.photographer_id, getShootSchedule({ scheduled_at: originalPayload?.scheduled_at, timezone: originalPayload?.timezone }).date,
    Array.isArray(itinerary) ? itinerary.map(row => [row.service_id, row.photographer_id, getShootSchedule({ scheduled_at: row.scheduled_at, timezone: originalPayload?.timezone }).date]) : []]);
  const [dayChanges, setDayChanges] = useState<{ scope: string; changes: ScheduleAdjustment[] }>({ scope: '', changes: [] });
  const scheduleAdjustments = useMemo(() => dayChanges.scope === scope ? dayChanges.changes : [], [dayChanges, scope]);
  useEffect(() => { if (dayChanges.scope !== scope && dayChanges.changes.length) setDayChanges({ scope, changes: [] }); }, [scope, dayChanges]);
  const [notifications, updateNotifications] = useState(initialNotifications ?? { client: true, photographer: true });
  const [notificationPreference, setNotificationPreference] = useState(false);
  const setNotifications = (value: { client: boolean; photographer: boolean }) => { updateNotifications(value); setNotificationPreference(true); onNotificationsChange?.(value); };
  const initialClientNotification = initialNotifications?.client;
  const initialPhotographerNotification = initialNotifications?.photographer;
  useEffect(() => {
    if (initialClientNotification !== undefined && initialPhotographerNotification !== undefined) {
      updateNotifications({ client: initialClientNotification, photographer: initialPhotographerNotification });
    }
  }, [initialClientNotification, initialPhotographerNotification]);
  const payload: TravelPayload | null = originalPayload && { ...originalPayload, ...(scheduleAdjustments.length ? { schedule_adjustments: scheduleAdjustments } : {}) };
  const key = payload ? JSON.stringify(payload, (field, value: unknown) => payload.shoot_id && field === 'service_lines' && Array.isArray(value) ? value.map(line => line.shoot_service_id ? line : { ...line, client_key: undefined }) : value) : '';
  const requestPayload = useRef(payload);
  requestPayload.current = payload;
  const [preview, setPreview] = useState<{ key: string; result: TravelFeasibility } | null>(null);
  const [loadingKey, setLoadingKey] = useState('');
  const [error, setError] = useState<{ key: string; booking?: boolean; message: string } | null>(null);
  const [featureEnabled, setFeatureEnabled] = useState(false);
  const [location, setLocation] = useState<{ key: string; confirmed: boolean }>({ key: '', confirmed: false });
  const [alternativesRequested, setAlternativesRequested] = useState('');
  const active = useRef<{ key: string; controller: AbortController } | null>(null);
  const currentKey = useRef(key);
  currentKey.current = key;
  const locationConfirmed = location.key === key && location.confirmed;
  const result = preview?.key === key ? preview.result : null;
  const enabled = result?.enabled ?? featureEnabled;
  const request = useCallback(async (includeAlternatives = false, confirmed = false) => {
    if (!key || currentKey.current !== key) return;
    active.current?.controller.abort();
    const controller = new AbortController();
    active.current = { key, controller };
    setLoadingKey(key); setError(null);
    if (includeAlternatives) setAlternativesRequested(key);
    try {
      const response = await fetch(`${API_BASE_URL}/api/photographer/availability/feasibility`, {
        method: 'POST', signal: controller.signal,
        headers: { Authorization: `Bearer ${localStorage.getItem('authToken') || localStorage.getItem('token') || ''}`, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ ...requestPayload.current, include_alternatives: includeAlternatives, ...(confirmed ? { travel_location_confirmed: true } : {}) }),
      });
      let data: unknown;
      try { data = await response.json(); } catch { throw new Error(travelRequestError(response, null)); }
      const next = readTravelFeasibility(data);
      if (!next && isBookingValidation(response.status, data)) throw new BookingValidationError(travelRequestError(response, data));
      if (!next || (!response.ok && response.status !== 422 && response.status !== 409)) throw new Error(travelRequestError(response, data));
      if (!controller.signal.aborted && currentKey.current === key) {
        setPreview({ key, result: next }); setFeatureEnabled(next.enabled);
      }
    } catch (caught) {
      if (!controller.signal.aborted && currentKey.current === key) setError({ key, booking: caught instanceof BookingValidationError, message: caught instanceof TypeError
        ? 'Could not reach the travel check. Check your connection and retry before confirming.'
        : caught instanceof Error ? caught.message : 'Unable to check travel.' });
    } finally {
      if (active.current?.controller === controller && !controller.signal.aborted) setLoadingKey('');
    }
  }, [key]);
  useEffect(() => {
    setPreview(null); setError(null); setAlternativesRequested('');
    active.current?.controller.abort();
    if (!key) { setLoadingKey(''); return; }
    setLoadingKey(key);
    const timer = window.setTimeout(() => void request(false, locationConfirmed), 350);
    return () => { window.clearTimeout(timer); active.current?.controller.abort(); };
  }, [key, locationConfirmed, request]);
  const loading = Boolean(key && (loadingKey === key || (!result && error?.key !== key)));
  const confirmation = useMemo<TravelConfirmation>(() => ({
    ...(locationConfirmed ? { travel_location_confirmed: true } : {}),
    ...(scheduleAdjustments.length ? { schedule_adjustments: scheduleAdjustments } : {}),
    ...(!requestedOnly && (notificationsSupported || notificationPreference) ? { notify_client: notifications.client, notify_photographer: notifications.photographer } : {}),
  }), [locationConfirmed, scheduleAdjustments, requestedOnly, notifications, notificationsSupported, notificationPreference]);
  const canOverride = canConfirmTravelException(result, requestedOnly);
  const canOverrideWorkingHours = canConfirmWorkingHoursException(result, payload, requestedOnly);
  // An unknown feature state is not a successful check. Staff must receive the
  // selected itinerary's response before saving; an explicit disabled result
  // still preserves legacy scheduling, and client intake remains request-only.
  const blocked = !requestedOnly && Boolean(key) && (loading || Boolean(error?.key === key)
    || Boolean(enabled && result && !result.available && !canOverride && !canOverrideWorkingHours));
  const saveConfirmation = useTravelSaveConfirmation({ key, result, payload, loading, blocked, requestedOnly, confirmation });
  const forceConfirmation = useForceSaveConfirmation({ key, result, payload, loading, error: error?.key === key, requestedOnly, confirmation });
  const acceptServerError = useCallback((data: unknown) => {
    if (currentKey.current !== key) return false;
    const next = readTravelFeasibility(data);
    if (!next) return false;
    active.current?.controller.abort(); setLoadingKey(''); setError(null); setPreview({ key, result: next }); setFeatureEnabled(next.enabled);
    return true;
  }, [key]);
  return {
    payload, notifications, notificationsSupported, setNotifications, onScheduleChange, scheduleAdjustments,
    setScheduleAdjustments: (changes: ScheduleAdjustment[]) => setDayChanges({ scope, changes }),
    result, enabled, loading, requestedOnly, timezone: typeof payload?.timezone === 'string' ? payload.timezone : undefined,
    proposedLocation: [payload?.address, payload?.city, payload?.state, payload?.zip].filter(value => typeof value === 'string' && value).join(', '),
    ...(error?.key === key && error.booking ? { bookingError: true } : {}),
    error: error?.key === key ? error.message : null,
    visible: Boolean(key && (enabled || loading || error?.key === key)),
    blocked, canOverride, canOverrideWorkingHours, confirmation, locationConfirmed, ...saveConfirmation, ...forceConfirmation,
    setLocationConfirmed: (confirmed: boolean) => setLocation({ key, confirmed }),
    retry: () => request(false, locationConfirmed),
    loadAlternatives: () => request(true, locationConfirmed),
    alternativesRequested: alternativesRequested === key, acceptServerError,
  };
}
export type TravelController = ReturnType<typeof useTravelFeasibility> & {
  onSaveWithWarning?: () => void;
  forceSaveBusy?: boolean;
  warningChanges?: ForceSaveChange[];
  dayScheduleScope?: boolean;
  photographerNames?: Record<string, string>;
  /** Draft payload lines carry ids only; names are display data kept out of requests. */
  serviceNames?: Record<string, string>;
};
