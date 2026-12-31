import { canChooseServiceChangeIntent, type ServiceChangeIntent } from '@/utils/activeShootWork';
import { captureServiceAdditions } from '../../modal/serviceAdditionReview';
import { getShootServiceItems } from '@/utils/shootServiceItems';
import { serviceRequiresPhotographer } from '@/utils/photographerAssignment';
import { useOverviewTravel } from '@/features/travel/useOverviewTravel';
import { useOverviewEditActionRegistration } from './useOverviewEditActionRegistration';
import { buildForceSaveChanges } from '@/features/travel/forceSaveChanges';
import { localSchedule, scheduleFieldsAfterVisit, shiftTravelVisit } from '@/features/travel/daySchedule';
import { getShootSchedule } from '@/utils/shootSchedule';
import { buildOverviewEditDraft } from './overviewEditDraft';
import { getOverviewEditableAddress, syncOverviewAddressDetails } from './overviewAddress';
import { buildOverviewPropertyDetails, getOverviewYearBuilt, hasOverviewBookingEdits } from './overviewYearBuilt';
import { getOverviewPropertyType } from './overviewPropertyType';
import { comparePhotographerDistance } from '@/utils/photographerDistanceSort';
import { resolveServicePrice } from './shootOverviewServicePricing';
import { withServiceDurationSnapshot } from './shootOverviewDurations';
import { useUnitAssignmentPayload } from '@/features/shoot-units/useUnitAssignmentPayload';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useShootMutationRefresh } from '@/hooks/useShootMutationRefresh';
import type { ShootData } from '@/types/shoots';
import { getBookedServiceQuantities, normalizeBookingQuantity } from '@/utils/bookedServiceQuantity';
import { API_BASE_URL } from '@/config/env';
import {
  getShootInvoiceAdjustmentTotal,
  isInvoiceAdjustmentServiceItem,
} from '@/utils/shootServiceItems';
import {
  getShootPhotographerAssignmentGroups,
  normalizeShootServiceCategoryKey,
} from '@/utils/shootPhotographerAssignments';
import { setNestedDraftValue } from './draftUtils';
import {
  deriveMetricsFromAddress,
  deriveServiceCategoryId,
  deriveServiceCategoryName,
  extractLookupPropertyDetails,
  buildServiceScheduleFields,
  formatDateForInput,
  formatEditableValue,
  formatTimeForInput,
  mapPhotographerPickerOption,
  normalizeOverviewServiceOption,
  useOverviewLookupData,
  usePhotographerAssignmentOptions,
  usePhotographerDistanceAvailability, getOverviewAvailabilityDuration,
} from './shootOverviewEditorSupport';
import { calculatePricingBreakdown, isDiscountEligibleService } from '@/utils/pricing';
import type {
  AddressDetailsForLookup,
  ClientOption,
  PhotographerPickerContext,
  PhotographerPickerOption,
  PresenceOption,
  ServiceCategoryOption,
  ServiceOption,
  ServiceScheduleFields,
  UseShootOverviewEditorArgs,
} from './shootOverviewEditorSupport';
import type {
  LegacyServiceItemRecord,
  ShootOverviewUpdatePayload,
  ShootWithLegacyOverviewFields,
} from './shootOverviewUpdateTypes';
import { useComplimentaryServiceMode } from './useComplimentaryServiceMode';
import { applyOverviewServicePayload } from './shootOverviewServicePayload';
import { getOverviewPhotographerRows } from './shootOverviewPhotographerRows';
import { useServiceEditorAssignments } from '@/components/shoots/useServiceEditorAssignments';
import {
  buildAvailabilitySegments,
  formatAvailabilitySummary,
  formatLocationLabel,
} from './overviewPhotographerDisplayUtils';
export function useShootOverviewEditor({
  shoot,
  isAdmin,
  role,
  isEditMode = false,
  canEditServicePlan = true,
  canEditAppointments = canEditServicePlan,
  canReassignPhotographer = shoot.canReassignPhotographer === true,
  onShootUpdate,
  onSave,
  onCancel,
  onRegisterEditActions,
  toast,
}: UseShootOverviewEditorArgs) {
  const buildAssignmentPayload = useUnitAssignmentPayload(shoot);
  const refreshShootMutations = useShootMutationRefresh();
  const [editedShoot, setEditedShoot] = useState<Partial<ShootData>>({});
  const [clients, setClients] = useState<ClientOption[]>(() => {
    if (!shoot.client) return [];
    return [{
      id: String(shoot.client.id),
      name: shoot.client.name || '',
      email: shoot.client.email || '',
      company: shoot.client.company || '',
    }];
  });
  const [selectedClientId, setSelectedClientId] = useState(() => (shoot.client ? String(shoot.client.id) : ''));
  const [editPhotographers, setEditPhotographers] = useState<PhotographerPickerOption[]>([]);
  const [selectedPhotographerIdEdit, setSelectedPhotographerIdEdit] = useState(() => (
    shoot.photographer?.id != null ? String(shoot.photographer.id) : ''
  ));
  const [clientSearchOpen, setClientSearchOpen] = useState(false);
  const [photographerSearchOpen, setPhotographerSearchOpen] = useState(false);
  const [perCategoryPhotographers, setPerCategoryPhotographers] = useState<Record<string, string>>({});
  const [perCategoryPopoverOpen, setPerCategoryPopoverOpen] = useState<Record<string, boolean>>({});
  const [servicesList, setServicesList] = useState<ServiceOption[]>([]);
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [serviceChangeIntent, setServiceChangeIntent] = useState<ServiceChangeIntent>('new_work');
  const hasNewServices = canChooseServiceChangeIntent(shoot) && selectedServiceIds.some(id =>
    !getShootServiceItems(shoot).some(item => String(item.serviceId) === id));
  const serviceSelectionTouchedRef = useRef(false);
  const servicePlanTouchedRef = useRef(false);
  const [servicePrices, setServicePrices] = useState<Record<string, string>>({});
  const [servicePhotographerPays, setServicePhotographerPays] = useState<Record<string, string>>({});
  const [serviceSchedules, setServiceSchedules] = useState<Record<string, ServiceScheduleFields>>({});
  const invoiceAdjustmentTotal = useMemo(
    () => getShootInvoiceAdjustmentTotal(shoot),
    [shoot],
  );
  const bookedServiceQuantities = useMemo(() => getBookedServiceQuantities(shoot), [shoot]);
  const [serviceQuantityChanges, setServiceQuantityChanges] = useState<Record<string, number>>({});
  const serviceQuantities = useMemo(
    () => ({ ...bookedServiceQuantities, ...serviceQuantityChanges }),
    [bookedServiceQuantities, serviceQuantityChanges],
  );
  const [serviceDialogOpen, setServiceDialogOpen] = useState(false);
  const [servicePanelCategory, setServicePanelCategory] = useState('all');
  const [serviceModalSearch, setServiceModalSearch] = useState('');
  const [presenceOption, setPresenceOption] = useState<PresenceOption>('');
  const [lockboxCode, setLockboxCode] = useState('');
  const [lockboxLocation, setLockboxLocation] = useState('');
  const [accessContactName, setAccessContactName] = useState('');
  const [accessContactPhone, setAccessContactPhone] = useState('');
  const [propertyMetricsEdit, setPropertyMetricsEdit] = useState({ beds: '', baths: '', sqft: '' });
  const [propertyYearBuiltEdit, setPropertyYearBuiltEdit] = useState('');
  const [propertyTypeEdit, setPropertyTypeEdit] = useState('');
  const [addressInput, setAddressInput] = useState('');
  const [assignPhotographerOpen, setAssignPhotographerOpen] = useState(false);
  const [selectedPhotographerId, setSelectedPhotographerId] = useState('');
  const [photographerPickerContext, setPhotographerPickerContext] = useState<PhotographerPickerContext>(null);
  const [photographers, setPhotographers] = useState<PhotographerPickerOption[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'distance' | 'availability'>('distance');
  const [showAllPhotographers, setShowAllPhotographers] = useState(true);
  const [isCalculatingDistances, setIsCalculatingDistances] = useState(false);
  const [isLoadingAvailability, setIsLoadingAvailability] = useState(false);
  const safeEditPhotographers = useMemo(
    () => (Array.isArray(editPhotographers) ? editPhotographers : []),
    [editPhotographers],
  );
  const photographerAssignments = useMemo(() => getShootPhotographerAssignmentGroups(shoot), [shoot]);
  const isAdminOrRep = Boolean(shoot.canManageBooking) || isAdmin || ['rep', 'representative', 'salesrep', 'sales_rep'].includes(role.trim().toLowerCase().replace(/[- ]/g, '_'));
  const canAssignServiceEditors = isAdmin || ['admin', 'superadmin', 'super_admin', 'editing_manager'].includes(role.trim().toLowerCase());
  const serviceEditors = useServiceEditorAssignments(shoot, isEditMode, canAssignServiceEditors);
  const {
    state: {
      enabled: isCompServiceMode,
      selectedSourceServiceIds: selectedCompSourceServiceIds,
      schedules: compServiceSchedules,
      photographerIds: compServicePhotographers,
      reasonCode: compReasonCode,
      reasonNote: compReasonNote,
      clientPays: compClientPays,
      payPhotographer: payCompPhotographer,
      paySalesRep: payCompSalesRep,
    },
    actions: {
      setModeEnabled: setCompServiceMode,
      toggleServiceSelection: toggleCompServiceSelection,
      updateServiceSchedule: updateCompServiceSchedule,
      applyServiceScheduleToAll: applyCompServiceScheduleToAll,
      setServicePhotographer: setCompServicePhotographer,
      setReasonCode: setCompReasonCode,
      setReasonNote: setCompReasonNote,
      setClientPays: setCompClientPays,
      setPayPhotographer: setPayCompPhotographer,
      setPaySalesRep: setPayCompSalesRep,
      getServicePhotographer: getCompServicePhotographer,
      markOrdinaryServiceMutationTouched,
      validateBeforeSave: validateCompServicesBeforeSave,
      buildPayload: buildCompServicePayload,
      reset: resetCompServiceMode,
    },
    sourceServiceOptions: compSourceServiceOptions,
    hasSelectedServices: hasComplimentaryServices,
  } = useComplimentaryServiceMode({
    shoot,
    isAdmin,
    isEditMode,
    selectedPhotographerId: selectedPhotographerIdEdit,
    catalogServices: servicesList,
    toast,
  });
  const initializeMetricsFromShoot = useCallback(() => {
    const legacyShoot = shoot as ShootWithLegacyOverviewFields;
    const propertyDetails = (shoot.propertyDetails ?? legacyShoot.property_details ?? {}) as Record<string, unknown>;
    setPropertyYearBuiltEdit(getOverviewYearBuilt(propertyDetails));
    setPropertyTypeEdit(getOverviewPropertyType(propertyDetails));
    setPropertyMetricsEdit({
      beds: formatEditableValue(propertyDetails.beds ?? propertyDetails.bedrooms ?? propertyDetails.bed ?? legacyShoot.beds ?? legacyShoot.bedrooms ?? ''),
      baths: formatEditableValue(propertyDetails.baths ?? propertyDetails.bathrooms ?? propertyDetails.bath ?? legacyShoot.baths ?? legacyShoot.bathrooms ?? ''),
      sqft: formatEditableValue(
        propertyDetails.sqft ??
        propertyDetails.squareFeet ??
        propertyDetails.square_feet ??
        legacyShoot.sqft ??
        legacyShoot.squareFeet ??
        legacyShoot.square_feet ??
        legacyShoot.livingArea ??
        legacyShoot.living_area ??
        '',
      ),
    });
  }, [shoot]);
  const updateField = useCallback((field: string, value: unknown) => {
    setEditedShoot((current) => setNestedDraftValue(current as Record<string, unknown>, field, value));
  }, []);
  const clearAddressDerivedState = useCallback(({ keepAddressInput = true }: { keepAddressInput?: boolean } = {}) => {
    if (!keepAddressInput) {
      setAddressInput('');
      updateField('location.address', '');
      updateField('location.fullAddress', '');
    }
    updateField('location.city', '');
    updateField('location.state', '');
    updateField('location.zip', '');
    updateField('location.latitude', undefined);
    updateField('location.longitude', undefined);
    updateField('propertyDetails', {});
    setPropertyMetricsEdit({ beds: '', baths: '', sqft: '' });
    setPropertyYearBuiltEdit('');
    setPropertyTypeEdit('');
  }, [updateField]);
  const handleAddressSelect = useCallback((details: AddressDetailsForLookup) => {
    const mergedAddress = details.address || details.formatted_address || '';
    setAddressInput(mergedAddress);
    updateField('location.address', mergedAddress);
    updateField('location.fullAddress', details.formatted_address || mergedAddress);
    updateField('location.city', details.city || '');
    updateField('location.state', details.state || '');
    updateField('location.zip', details.zip || '');
    updateField('location.latitude', details.latitude);
    updateField('location.longitude', details.longitude);
    const lookupDetails = extractLookupPropertyDetails(details);
    updateField('propertyDetails', lookupDetails);
    setPropertyYearBuiltEdit(getOverviewYearBuilt(lookupDetails));
    setPropertyTypeEdit(getOverviewPropertyType(lookupDetails));

    const derivedMetrics = deriveMetricsFromAddress(details);
    setPropertyMetricsEdit({
      beds: formatEditableValue(derivedMetrics.bedrooms),
      baths: formatEditableValue(derivedMetrics.bathrooms),
      sqft: formatEditableValue(derivedMetrics.sqft),
    });
  }, [updateField]);

  const effectiveSqft = useMemo(() => {
    const legacyShoot = shoot as ShootWithLegacyOverviewFields;
    const legacyPropertyDetails = (shoot.propertyDetails ?? legacyShoot.property_details ?? {}) as Record<string, unknown>;
    const rawSqft = isEditMode
      ? propertyMetricsEdit.sqft
      : legacyPropertyDetails.sqft ??
        legacyShoot.sqft ??
        legacyShoot.squareFeet ??
        legacyShoot.square_feet ??
        legacyShoot.livingArea ??
        legacyShoot.living_area ??
        null;
    if (rawSqft === '' || rawSqft === null || rawSqft === undefined) return null;
    const parsedSqft = Number(rawSqft);
    return Number.isFinite(parsedSqft) ? parsedSqft : null;
  }, [isEditMode, propertyMetricsEdit.sqft, shoot]);

  useEffect(() => {
    serviceSelectionTouchedRef.current = false;
    setServiceChangeIntent('new_work');
    setServiceQuantityChanges({});
  }, [isEditMode, shoot.id]);

  const canInitializeServiceSelection = useCallback(
    () => !serviceSelectionTouchedRef.current,
    [],
  );

  useOverviewLookupData(
    isEditMode,
    shoot,
    effectiveSqft,
    resolveServicePrice,
    setClients,
    setServicesList,
    setSelectedServiceIds,
    setServicePrices,
    setServicePhotographerPays,
    setServiceSchedules,
    canInitializeServiceSelection,
  );

  const editBase = useRef(shoot);
  const initializedEdit = useRef<string | null>(null);
  useEffect(() => {
    if (!isEditMode) { initializedEdit.current = null; return; }
    if (initializedEdit.current === String(shoot.id)) return;
    initializedEdit.current = String(shoot.id);
    editBase.current = shoot;
    servicePlanTouchedRef.current = false;

    const legacyShoot = shoot as ShootWithLegacyOverviewFields;
    const propertyDetails = (shoot.propertyDetails ?? legacyShoot.property_details ?? {}) as Record<string, unknown>;
    setServiceSchedules({});
    setEditedShoot(buildOverviewEditDraft(shoot, shoot.scheduledDate ? formatDateForInput(shoot.scheduledDate) : ''));
    setAddressInput(getOverviewEditableAddress(shoot));
    initializeMetricsFromShoot();
    if (shoot.client) setSelectedClientId(String(shoot.client.id));
    setSelectedPhotographerIdEdit(shoot.photographer?.id != null ? String(shoot.photographer.id) : '');

    const nextPerCategoryPhotographers: Record<string, string> = {};
    for (const group of photographerAssignments.groups) {
      const photographerId = group.photographer?.id;
      if (photographerId != null && !nextPerCategoryPhotographers[group.key]) {
        nextPerCategoryPhotographers[group.key] = String(photographerId);
      }
    }
    setPerCategoryPhotographers(nextPerCategoryPhotographers);
    setServiceSchedules((current) => {
      // Do NOT fabricate the shoot/order date for services that have no
      // schedule of their own. Unscheduled services must stay EMPTY so the
      // pickers render "Select date"/"Select time" (UNASSIGNED). Any real
      // per-service schedule is hydrated by `fetchServices`.
      const nextSchedules: Record<string, ServiceScheduleFields> = {};
      selectedServiceIds.forEach((serviceId) => {
        nextSchedules[serviceId] = current[serviceId] || { date: '', time: '' };
      });
      return nextSchedules;
    });
    const presenceOptionValue = propertyDetails.presenceOption;
    setPresenceOption(presenceOptionValue === 'lockbox' || presenceOptionValue === 'other' || presenceOptionValue === 'self' ? presenceOptionValue : '');
    setLockboxCode(typeof propertyDetails.lockboxCode === 'string' ? propertyDetails.lockboxCode : '');
    setLockboxLocation(typeof propertyDetails.lockboxLocation === 'string' ? propertyDetails.lockboxLocation : '');
    setAccessContactName(typeof propertyDetails.accessContactName === 'string' ? propertyDetails.accessContactName : '');
    setAccessContactPhone(typeof propertyDetails.accessContactPhone === 'string' ? propertyDetails.accessContactPhone : '');
  }, [initializeMetricsFromShoot, isEditMode, photographerAssignments.groups, selectedServiceIds, shoot]);

  useEffect(() => {
    if (!isEditMode || selectedServiceIds.length > 0 || serviceSelectionTouchedRef.current) return;

    const legacyShoot = shoot as ShootWithLegacyOverviewFields;
    const serviceObjects = (
      (Array.isArray(shoot.serviceObjects) ? shoot.serviceObjects : []) as unknown as LegacyServiceItemRecord[]
    ).filter((item) => !isInvoiceAdjustmentServiceItem(item));
    const rawSourceItems: LegacyServiceItemRecord[] = (
      Array.isArray(legacyShoot.serviceItems) && legacyShoot.serviceItems.length > 0
        ? legacyShoot.serviceItems as LegacyServiceItemRecord[]
        : Array.isArray(legacyShoot.service_items) && legacyShoot.service_items.length > 0
          ? legacyShoot.service_items as LegacyServiceItemRecord[]
          : serviceObjects
    ).filter((item) => !isInvoiceAdjustmentServiceItem(item));
    const serviceObjectsById = new Map<string, LegacyServiceItemRecord>();
    serviceObjects.forEach((serviceObject) => {
      const id = serviceObject?.service_id ?? serviceObject?.serviceId ?? serviceObject?.id;
      if (id !== null && id !== undefined) serviceObjectsById.set(String(id), serviceObject);
    });
    const sourceItems = rawSourceItems.map((item) => {
      if (!item || typeof item !== 'object') return item;
      const id = item.service_id ?? item.serviceId ?? item.id;
      const serviceObject = id !== null && id !== undefined ? serviceObjectsById.get(String(id)) : null;
      if (!serviceObject) return item;
      return {
        ...serviceObject,
        ...item,
        duration_minutes: item.duration_minutes ?? serviceObject.duration_minutes,
        scheduled_at: item.scheduled_at ?? item.scheduledAt ?? serviceObject.scheduled_at ?? serviceObject.scheduledAt,
        scheduledAt: item.scheduledAt ?? item.scheduled_at ?? serviceObject.scheduledAt ?? serviceObject.scheduled_at,
      };
    });

    const ids: string[] = [];
    const fallbackServices: ServiceOption[] = [];
    const schedules: Record<string, ServiceScheduleFields> = {};

    sourceItems.forEach((item) => {
      if (!item || typeof item !== 'object') return;
      const rawServiceId = item.service_id ?? item.serviceId ?? item.id;
      if (rawServiceId === null || rawServiceId === undefined) return;
      const serviceId = String(rawServiceId);
      if (!serviceId || ids.includes(serviceId)) return;
      ids.push(serviceId);
      const scheduledAt = item.scheduled_at ?? item.scheduledAt;
      // Keep unscheduled services EMPTY instead of fabricating the order date.
      schedules[serviceId] = withServiceDurationSnapshot(buildServiceScheduleFields(scheduledAt, shoot.timezone), item);
      const serviceName = item.name ?? item.service_name ?? item.serviceName;
      if (serviceName) {
        const service = normalizeOverviewServiceOption({
          ...item,
          id: serviceId,
          name: String(serviceName),
          price: item.price ?? item.subtotal ?? 0,
        });
        if (service) fallbackServices.push(service);
      }
    });

    if (ids.length === 0) return;
    setSelectedServiceIds(ids);
    setServiceSchedules((current) => ({ ...current, ...schedules }));
    setServicesList((current) => {
      const merged = new Map(current.map((service) => [service.id, service]));
      fallbackServices.forEach((service) => {
        if (!merged.has(service.id)) merged.set(service.id, service);
      });
      return Array.from(merged.values());
    });
  }, [isEditMode, selectedServiceIds.length, shoot]);

  const travel = useOverviewTravel({ active: isEditMode && canEditAppointments, draft: editedShoot, shoot, isAdmin, role, omitStandardServices: hasComplimentaryServices,
    selectedServiceIds, serviceSchedules, servicePrices, servicePhotographerPays, serviceQuantities: serviceQuantityChanges,
    perCategoryPhotographers, serviceEditorChanges: serviceEditors.serviceEditorChanges, servicesList, effectiveSqft,
    onScheduleChange: change => {
      const next = localSchedule(change.scheduledAt, change.timezone);
      if (!travel.payload) return;
      setServiceSchedules(current => scheduleFieldsAfterVisit(travel.payload!, current, change));
      if (shiftTravelVisit(travel.payload, change).scheduled_at !== travel.payload.scheduled_at)
        setEditedShoot(current => ({ ...current, scheduledDate: next.date, time: next.time }));
    },
    assignment: !isEditMode && assignPhotographerOpen && selectedPhotographerId ? buildAssignmentPayload('photographer_id', selectedPhotographerId) : null });
  const { confirmForceSave, confirmSave, acceptServerError } = travel;
  const handleSave = useCallback(async (withWarning = false) => {
    if (!onSave) return;
    // The draft only ever holds display fields; the service payload keys below
    // are request-shaped, so the two types deliberately do not overlap.
    const updates = { ...editedShoot } as unknown as ShootOverviewUpdatePayload;
    const original = editBase.current;
    const incomingPropertyDetails =
      updates.propertyDetails && typeof updates.propertyDetails === 'object'
        ? { ...(updates.propertyDetails as Record<string, unknown>) }
        : null;
    let propertyUpdate: ReturnType<typeof buildOverviewPropertyDetails>;
    try {
      propertyUpdate = buildOverviewPropertyDetails({ shoot: editBase.current, incoming: incomingPropertyDetails,
        metrics: propertyMetricsEdit, year: propertyYearBuiltEdit, propertyType: propertyTypeEdit, presenceOption,
        lockboxCode, lockboxLocation, accessContactName, accessContactPhone });
    } catch (error) {
      toast({ title: 'Check year built', description: error instanceof Error ? error.message : 'Enter a valid year.', variant: 'destructive' });
      return;
    }
    if (propertyUpdate.metadataOnly && !servicePlanTouchedRef.current && !serviceSelectionTouchedRef.current
      && !hasComplimentaryServices && Object.keys(serviceEditors.serviceEditorChanges).length === 0
      && !hasOverviewBookingEdits(editedShoot, original)) {
      const defaults = 'property_type' in propertyUpdate.details ? { notify_client: false, notify_photographer: false } : {};
      onSave({ editVersion: original.editVersion, propertyDetails: propertyUpdate.details, ...defaults }, travel.acceptServerError);
      return;
    }
    updates.propertyDetails = syncOverviewAddressDetails(original, updates.location?.address, propertyUpdate.details);
    if (canEditAppointments && (withWarning ? !travel.canForceSave : travel.blocked)) { toast(travel.bookingError ? { title: 'Review booking details', description: travel.error, variant: 'destructive' } : { title: 'Review travel before saving', description: 'Resolve the travel warning or approve an authorized exception.', variant: 'destructive' }); return; }
    if (canEditAppointments && !validateCompServicesBeforeSave()) return;

    if (updates.client?.id !== undefined && updates.client.id !== null) {
      const clientId = typeof updates.client.id === 'string' ? parseInt(updates.client.id, 10) : Number(updates.client.id);
      if (!Number.isNaN(clientId) && clientId > 0) {
        updates.client = { ...updates.client, id: clientId };
      }
    }
    if (updates.photographer?.id !== undefined && updates.photographer.id !== null) {
      const photographerId = typeof updates.photographer.id === 'string' ? parseInt(updates.photographer.id, 10) : Number(updates.photographer.id);
      if (!Number.isNaN(photographerId) && photographerId > 0) {
        updates.photographer = { ...updates.photographer, id: photographerId };
      } else {
        delete updates.photographer;
      }
    }
    if (canEditServicePlan && !hasComplimentaryServices) {
      updates.serviceAdditionDraft = captureServiceAdditions(original, selectedServiceIds, serviceQuantityChanges,
        servicesList, serviceChangeIntent, !propertyUpdate.unchanged || servicePlanTouchedRef.current
          || hasOverviewBookingEdits(editedShoot, original) || Object.keys(serviceEditors.serviceEditorChanges).length > 0);
    }
    if (!canEditAppointments) {
      delete updates.scheduledDate;
      delete updates.time;
      delete updates.photographer;
    }

    try {
      applyOverviewServicePayload({
        updates,
        shoot,
        isAdmin,
        omitStandardServices: !canEditServicePlan || hasComplimentaryServices,
        canEditAppointments,
        selectedServiceIds,
        serviceSchedules,
        servicePrices,
        servicePhotographerPays,
        serviceQuantities: serviceQuantityChanges,
        perCategoryPhotographers,
        serviceEditorChanges: serviceEditors.serviceEditorChanges,
        servicesList, effectiveSqft,
      });
    } catch (error) {
      toast({
        title: 'Schedule needs attention',
        description: error instanceof Error ? error.message : 'Unable to save this schedule.',
        variant: 'destructive',
      });
      return;
    }

    if ((hasNewServices || updates.serviceAdditionDraft) && !hasComplimentaryServices) updates.service_change_intent = serviceChangeIntent;
    const complimentaryServiceOptions = canEditAppointments ? buildCompServicePayload() : null;
    if (complimentaryServiceOptions) {
      updates.complimentary_service_options = complimentaryServiceOptions;
    }

    // `onSave` is typed against the display model, while this payload carries the
    // request-shaped service keys the endpoint requires.
    const travelConfirmation = canEditAppointments ? await (withWarning ? confirmForceSave() : confirmSave()) : {};
    if (!travelConfirmation) return;
    if (updates.serviceAdditionDraft && Object.keys(travelConfirmation).some(key => !['notify_client', 'notify_photographer'].includes(key))) {
      updates.serviceAdditionDraft.additionsOnly = false;
    }
    onSave({ ...updates, ...travelConfirmation } as unknown as Partial<ShootData>, travel.acceptServerError);
  }, [
    accessContactName,
    accessContactPhone,
    hasNewServices,
    serviceChangeIntent,
    canEditServicePlan,
    canEditAppointments,
    buildCompServicePayload,
    editedShoot,
    effectiveSqft,
    lockboxCode,
    lockboxLocation,
    onSave,
    perCategoryPhotographers,
    serviceEditors.serviceEditorChanges,
    presenceOption,
    propertyMetricsEdit,
    propertyYearBuiltEdit,
    propertyTypeEdit,
    isAdmin,
    hasComplimentaryServices,
    selectedServiceIds,
    servicePhotographerPays,
    serviceQuantityChanges,
    servicePrices,
    serviceSchedules,
    servicesList,
    shoot,
    toast,
    validateCompServicesBeforeSave, travel.blocked, travel.bookingError, travel.error, confirmSave, travel.acceptServerError, travel.canForceSave, confirmForceSave,
  ]);

  // An UNSET service schedule must stay empty (UNASSIGNED) rather than
  // inheriting the shoot/order date. The pickers render '' as
  // "Select date"/"Select time"; save converts a chosen date with no time
  // to a default time via buildScheduledAtIso.
  const defaultServiceSchedule = useMemo<ServiceScheduleFields>(
    () => ({ date: '', time: '' }),
    [],
  );

  useEffect(() => {
    if (!isEditMode || (selectedServiceIds.length === 0 && !serviceSelectionTouchedRef.current)) return;
    setServiceSchedules((current) => {
      let changed = false;
      const next: Record<string, ServiceScheduleFields> = {};
      selectedServiceIds.forEach((serviceId) => {
        next[serviceId] = current[serviceId] || defaultServiceSchedule;
        if (!current[serviceId]) changed = true;
      });
      Object.keys(current).forEach((serviceId) => {
        if (!selectedServiceIds.includes(serviceId)) changed = true;
      });
      return changed ? next : current;
    });
  }, [defaultServiceSchedule, isEditMode, selectedServiceIds]);

  const updateServiceSchedule = useCallback((serviceId: string, field: keyof ServiceScheduleFields, value: string | number) => {
    servicePlanTouchedRef.current = true;
    markOrdinaryServiceMutationTouched();
    setServiceSchedules((current) => ({
      ...current,
      [serviceId]: {
        ...(current[serviceId] || defaultServiceSchedule),
        [field]: value,
      },
    }));
  }, [defaultServiceSchedule, markOrdinaryServiceMutationTouched]);

  const applyServiceScheduleToAll = useCallback((sourceServiceId: string) => {
    servicePlanTouchedRef.current = true;
    markOrdinaryServiceMutationTouched();
    setServiceSchedules((current) => {
      const source = current[sourceServiceId] || defaultServiceSchedule;
      const next = { ...current };
      selectedServiceIds.forEach((id) => {
        next[id] = { ...current[id], date: source.date, time: source.time };
      });
      return next;
    });
  }, [defaultServiceSchedule, markOrdinaryServiceMutationTouched, selectedServiceIds]);

  const handleCancel = useCallback(() => {
    setEditedShoot({});
    initializeMetricsFromShoot();
    setClientSearchOpen(false);
    setPhotographerSearchOpen(false);
    setServiceModalSearch('');
    setSearchQuery('');
    resetCompServiceMode();
    if (onCancel) onCancel();
  }, [initializeMetricsFromShoot, onCancel, resetCompServiceMode]);

  useOverviewEditActionRegistration({ save: handleSave, cancel: handleCancel }, isEditMode, onRegisterEditActions);

  const serviceCategoryOptions = useMemo<ServiceCategoryOption[]>(() => {
    if (!servicesList.length) return [];
    const categories = new Map<string, ServiceCategoryOption>();
    servicesList.forEach((service) => {
      const id = deriveServiceCategoryId(service);
      const name = deriveServiceCategoryName(service);
      const existing = categories.get(id);
      if (existing) {
        existing.count += 1;
      } else {
        categories.set(id, { id, name, count: 1 });
      }
    });
    return Array.from(categories.values());
  }, [servicesList]);

  const panelServices = useMemo(() => {
    if (!servicesList.length) return [];
    let filteredServices = servicesList;
    if (servicePanelCategory) {
      filteredServices = filteredServices.filter((service) => deriveServiceCategoryId(service) === servicePanelCategory);
    }
    if (serviceModalSearch) {
      const query = serviceModalSearch.toLowerCase();
      filteredServices = filteredServices.filter((service) => service.name.toLowerCase().includes(query));
    }
    return filteredServices;
  }, [serviceModalSearch, servicePanelCategory, servicesList]);

  useEffect(() => {
    if (!serviceCategoryOptions.length) return;
    const hasSelectedCategory = serviceCategoryOptions.some((category) => category.id === servicePanelCategory);
    if (!hasSelectedCategory) {
      setServicePanelCategory(serviceCategoryOptions[0].id);
    }
  }, [serviceCategoryOptions, servicePanelCategory]);

  const toggleServiceSelection = useCallback((serviceId: string) => {
    serviceSelectionTouchedRef.current = true;
    markOrdinaryServiceMutationTouched();
    setSelectedServiceIds((current) => {
      if (current.includes(serviceId)) {
        setServiceQuantityChanges((quantities) => ({ ...quantities, [serviceId]: 1 }));
        setServicePrices((prices) => {
          const nextPrices = { ...prices };
          delete nextPrices[serviceId];
          return nextPrices;
        });
        setServicePhotographerPays((pays) => {
          const nextPays = { ...pays };
          delete nextPays[serviceId];
          return nextPays;
        });
        return current.filter((id) => id !== serviceId);
      }
      return [...current, serviceId];
    });
  }, [markOrdinaryServiceMutationTouched]);

  const updateServiceQuantity = useCallback((serviceId: string, value: unknown) => {
    const quantity = normalizeBookingQuantity(value);
    if (quantity === normalizeBookingQuantity(serviceQuantities[serviceId])) return;
    serviceSelectionTouchedRef.current = true;
    markOrdinaryServiceMutationTouched();
    setServiceQuantityChanges((current) => ({ ...current, [serviceId]: quantity }));
  }, [markOrdinaryServiceMutationTouched, serviceQuantities]);

  useEffect(() => {
    const serviceSubtotal = selectedServiceIds.reduce((sum, serviceId) => {
      const service = servicesList.find((serviceOption) => serviceOption.id === serviceId);
      if (!service) return sum;
      const resolvedPrice = resolveServicePrice(service, effectiveSqft, servicePrices[serviceId]).price;
      const quantity = normalizeBookingQuantity(serviceQuantities[serviceId]);
      return sum + (Number.isNaN(resolvedPrice) ? 0 : resolvedPrice * quantity);
    }, 0);
    const rawTaxRate = Number(editedShoot.payment?.taxRate ?? shoot.payment?.taxRate ?? 0);
    const normalizedTaxRate = rawTaxRate > 1 ? rawTaxRate / 100 : rawTaxRate;
    const pricing = calculatePricingBreakdown({
      serviceSubtotal,
      discountEligibleSubtotal: selectedServiceIds.reduce((sum, serviceId) => {
        const service = servicesList.find((option) => option.id === serviceId);
        if (!service || !isDiscountEligibleService(service)) return sum;
        const price = resolveServicePrice(service, effectiveSqft, servicePrices[serviceId]).price;
        return sum + (Number.isNaN(price) ? 0 : price * normalizeBookingQuantity(serviceQuantities[serviceId]));
      }, 0),
      discountType: editedShoot.payment?.discountType !== undefined ? editedShoot.payment.discountType : shoot.payment?.discountType ?? null,
      discountValue: editedShoot.payment?.discountValue !== undefined ? editedShoot.payment.discountValue : shoot.payment?.discountValue ?? null,
      taxRate: normalizedTaxRate,
    });
    const automaticTotal = Number(Math.max(pricing.totalQuote + invoiceAdjustmentTotal, 0).toFixed(2));
    const adjustedTotal = editedShoot.adminAdjustedTotalQuote;
    const displayedTotal = adjustedTotal !== null
      && adjustedTotal !== undefined
      && Number.isFinite(Number(adjustedTotal))
      ? Number(adjustedTotal)
      : automaticTotal;

    updateField('payment.serviceSubtotal', pricing.serviceSubtotal);
    updateField('payment.discountAmount', pricing.discountAmount);
    updateField('payment.discountedSubtotal', pricing.discountedSubtotal);
    updateField('payment.baseQuote', pricing.discountedSubtotal);
    updateField('payment.taxAmount', pricing.taxAmount);
    updateField('payment.invoiceAdjustmentsTotal', invoiceAdjustmentTotal);
    updateField('payment.orderTotal', displayedTotal);
    updateField('payment.totalQuote', displayedTotal);
  }, [
    editedShoot.adminAdjustedTotalQuote,
    editedShoot.payment?.discountType,
    editedShoot.payment?.discountValue,
    editedShoot.payment?.taxRate,
    serviceQuantities,
    effectiveSqft,
    invoiceAdjustmentTotal,
    selectedServiceIds,
    servicePrices,
    servicesList,
    shoot.payment?.discountType,
    shoot.payment?.discountValue,
    shoot.payment?.taxRate,
    updateField,
  ]);

  const getShootLocation = useCallback(() => {
    const legacyShoot = shoot as ShootWithLegacyOverviewFields;
    const editedLocation = isEditMode ? editedShoot.location : undefined;
    const address =
      (typeof editedLocation?.address === 'string' ? editedLocation.address : undefined)
      || shoot.location?.address
      || legacyShoot.address
      || '';
    const city =
      (typeof editedLocation?.city === 'string' ? editedLocation.city : undefined)
      || shoot.location?.city
      || legacyShoot.city
      || '';
    const state =
      (typeof editedLocation?.state === 'string' ? editedLocation.state : undefined)
      || shoot.location?.state
      || legacyShoot.state
      || '';
    const zip =
      (typeof editedLocation?.zip === 'string' ? editedLocation.zip : undefined)
      || shoot.location?.zip
      || legacyShoot.zip
      || '';
    const latitudeRaw = editedLocation?.latitude ?? shoot.location?.latitude
      ?? (legacyShoot as { latitude?: number }).latitude;
    const longitudeRaw = editedLocation?.longitude ?? shoot.location?.longitude
      ?? (legacyShoot as { longitude?: number }).longitude;
    const latitude = typeof latitudeRaw === 'number' && Number.isFinite(latitudeRaw) ? latitudeRaw : undefined;
    const longitude = typeof longitudeRaw === 'number' && Number.isFinite(longitudeRaw) ? longitudeRaw : undefined;
    return { address, city, state, zip, latitude, longitude };
  }, [editedShoot.location, isEditMode, shoot]);

  const photographerRoster = usePhotographerAssignmentOptions(
    assignPhotographerOpen,
    safeEditPhotographers,
    isAdminOrRep,
    isEditMode,
    setPhotographers,
    setEditPhotographers,
    String(shoot.id),
  );

  const legacyScheduleShoot = shoot as ShootWithLegacyOverviewFields;
  const photographerPickerScheduleDate = formatDateForInput(
    String(editedShoot.scheduledDate ?? legacyScheduleShoot.scheduled_at ?? legacyScheduleShoot.scheduledAt ?? shoot.scheduledDate ?? ''),
  );
  const photographerPickerScheduleTime =
    formatTimeForInput(String(editedShoot.time ?? legacyScheduleShoot.scheduled_at ?? legacyScheduleShoot.scheduledAt ?? shoot.time ?? ''))
    || '10:00';

  const pickerServices = servicesList.filter(service => selectedServiceIds.includes(service.id) && normalizeShootServiceCategoryKey(deriveServiceCategoryName(service)) === photographerPickerContext?.categoryKey);
  const isOffsiteArtistPicker = pickerServices.length > 0 && pickerServices.every(service => !serviceRequiresPhotographer(service));
  const pickerAvailability = usePhotographerDistanceAvailability(
    assignPhotographerOpen && !isOffsiteArtistPicker,
    photographers,
    isAdminOrRep,
    getShootLocation,
    photographerPickerScheduleDate,
    photographerPickerScheduleTime,
    setPhotographers,
    setIsCalculatingDistances,
    setIsLoadingAvailability,
    getOverviewAvailabilityDuration(servicesList, selectedServiceIds, photographerPickerContext, serviceSchedules, photographerPickerScheduleDate, photographerPickerScheduleTime, perCategoryPhotographers, photographerAssignments.groups, selectedPhotographerIdEdit, effectiveSqft, photographers.map(person => person.id)),
    String(shoot.id),
  );

  const fallbackAssignedPhotographers = useMemo(() => {
    const photographersMap = new Map<string, PhotographerPickerOption>();
    const addPhotographer = (photographer?: { id?: string | number | null } | null) => {
      if (!photographer?.id) return;
      const mappedPhotographer = mapPhotographerPickerOption(photographer);
      photographersMap.set(String(mappedPhotographer.id), mappedPhotographer);
    };

    addPhotographer(shoot.photographer);
    photographerAssignments.groups.forEach((group) => addPhotographer(group.photographer));

    return Array.from(photographersMap.values());
  }, [photographerAssignments.groups, shoot.photographer]);

  const photographerPickerOptions = useMemo(() => {
    if (photographers.length > 0) return photographers;
    if (safeEditPhotographers.length > 0) {
      return safeEditPhotographers.map((photographer) => ({ ...photographer }));
    }
    return fallbackAssignedPhotographers;
  }, [fallbackAssignedPhotographers, photographers, safeEditPhotographers]);

  const filteredAndSortedPhotographers = useMemo(() => {
    let filteredPhotographers = [...photographerPickerOptions];
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filteredPhotographers = filteredPhotographers.filter((photographer) =>
        photographer.name.toLowerCase().includes(query)
        || photographer.email?.toLowerCase().includes(query)
        || photographer.city?.toLowerCase().includes(query)
        || photographer.state?.toLowerCase().includes(query),
      );
    }
    if (!isOffsiteArtistPicker && !showAllPhotographers) {
      filteredPhotographers = filteredPhotographers.filter(photographer =>
        Boolean(pickerAvailability?.byId.get(String(photographer.id))?.net_available_slots?.length));
    }

    filteredPhotographers.sort((first, second) => {
      if (isOffsiteArtistPicker) return first.name.localeCompare(second.name);
      const firstAvailable = Boolean(first.hasAvailability || first.netAvailableSlots?.length);
      const secondAvailable = Boolean(second.hasAvailability || second.netAvailableSlots?.length);
      if (sortBy === 'availability') {
        if (firstAvailable !== secondAvailable) return firstAvailable ? -1 : 1;
        const firstSlots = first.netAvailableSlots?.length || 0;
        const secondSlots = second.netAvailableSlots?.length || 0;
        if (firstSlots !== secondSlots) return secondSlots - firstSlots;
      }
      if (sortBy === 'distance') {
        return comparePhotographerDistance(first, second);
      }
      return first.name.localeCompare(second.name);
    });

    return filteredPhotographers;
  }, [photographerPickerOptions, searchQuery, showAllPhotographers, sortBy, isOffsiteArtistPicker, pickerAvailability?.byId]);

  const resolvePhotographerDetails = useCallback((photographerId?: string | null) => {
    if (!photographerId) return null;
    const normalizedId = String(photographerId);
    return (
      photographerPickerOptions.find((photographer) => String(photographer.id) === normalizedId)
      || safeEditPhotographers.find((photographer) => String(photographer.id) === normalizedId)
      || (shoot.photographer && String(shoot.photographer.id) === normalizedId ? shoot.photographer : null)
    );
  }, [photographerPickerOptions, safeEditPhotographers, shoot.photographer]);

  const closePhotographerPicker = useCallback(() => {
    setAssignPhotographerOpen(false);
    setSearchQuery('');
    setSelectedPhotographerId('');
    setPhotographerPickerContext(null);
  }, []);

  const openEditPhotographerPicker = useCallback((context: Exclude<PhotographerPickerContext, null>) => {
    if (!canReassignPhotographer) return;
    const initialSelection = context.complimentarySourceServiceId
      ? getCompServicePhotographer(context.complimentarySourceServiceId)
      : context.categoryKey
        ? perCategoryPhotographers[context.categoryKey] ?? selectedPhotographerIdEdit ?? ''
        : selectedPhotographerIdEdit || '';
    setPhotographerPickerContext(context);
    setSelectedPhotographerId(initialSelection);
    setSearchQuery('');
    setAssignPhotographerOpen(true);
  }, [canReassignPhotographer, getCompServicePhotographer, perCategoryPhotographers, selectedPhotographerIdEdit]);

  const editModePhotographerRows = useMemo(() => {
    return getOverviewPhotographerRows({ shootPhotographer: shoot.photographer, isEditMode, selectedServiceIds, servicesList, perCategoryPhotographers,
      selectedPhotographerId: selectedPhotographerIdEdit, groups: photographerAssignments.groups, resolvePhotographer: resolvePhotographerDetails });
  }, [
    isEditMode,
    perCategoryPhotographers,
    photographerAssignments.groups,
    resolvePhotographerDetails,
    selectedPhotographerIdEdit,
    selectedServiceIds,
    servicesList,
    shoot.photographer,
  ]);

  const handleAssignPhotographer = useCallback(async () => {
    if (!canReassignPhotographer || !selectedPhotographerId || (!isEditMode && travel.blocked)) return;
    const selectedPhotographer = resolvePhotographerDetails(selectedPhotographerId);

    if (isEditMode) {
      const nextPhotographer = {
        id: selectedPhotographerId,
        name: selectedPhotographer?.name || 'Selected photographer',
        email: selectedPhotographer?.email || '',
      };

      if (photographerPickerContext?.complimentarySourceServiceId) {
        const sourceShootServiceId = photographerPickerContext.complimentarySourceServiceId;
        setCompServicePhotographer(sourceShootServiceId, selectedPhotographerId);
        toast({
          title: 'Comp photographer updated',
          description: `${nextPhotographer.name} is selected for this return-visit service.`,
        });
        closePhotographerPicker();
        return;
      }

      if (photographerPickerContext?.categoryKey) {
        servicePlanTouchedRef.current = true;
        markOrdinaryServiceMutationTouched();
        const { categoryKey, categoryName } = photographerPickerContext;
        setPerCategoryPhotographers((current) => ({ ...current, [categoryKey]: selectedPhotographerId }));
        updateField(`perCategoryPhotographers.${categoryKey}`, selectedPhotographerId);

        if (editModePhotographerRows.length === 1) {
          setSelectedPhotographerIdEdit(selectedPhotographerId);
          updateField('photographer', nextPhotographer);
        }

        toast({
          title: 'Photographer updated',
          description: categoryName
            ? `${nextPhotographer.name} is selected for ${categoryName}.`
            : 'Photographer selection updated.',
        });
      } else {
        setSelectedPhotographerIdEdit(selectedPhotographerId);
        updateField('photographer', nextPhotographer);
        toast({
          title: 'Photographer updated',
          description: `${nextPhotographer.name} is selected for this shoot.`,
        });
      }

      closePhotographerPicker();
      return;
    }

    try {
      const token = localStorage.getItem('authToken') || localStorage.getItem('token');
      const travelConfirmation = await confirmSave();
      if (!travelConfirmation) return;
      const response = await fetch(`${API_BASE_URL}/api/shoots/${shoot.id}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ ...buildAssignmentPayload('photographer_id', selectedPhotographerId), ...travelConfirmation }),
      });
      if (!response.ok) { acceptServerError(await response.json()); throw new Error('Failed to assign photographer'); }

      toast({
        title: 'Success',
        description: 'Photographer assigned successfully',
      });
      closePhotographerPicker();
      refreshShootMutations(shoot.id);
      onShootUpdate();
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to assign photographer',
        variant: 'destructive',
      });
    }
  }, [
    canReassignPhotographer, travel.blocked, confirmSave, acceptServerError, buildAssignmentPayload,
    closePhotographerPicker,
    editModePhotographerRows.length,
    isEditMode,
    onShootUpdate,
    photographerPickerContext,
    markOrdinaryServiceMutationTouched,
    refreshShootMutations,
    resolvePhotographerDetails,
    selectedPhotographerId,
    setCompServicePhotographer,
    shoot.id,
    toast,
    updateField,
  ]);

  return {
    travel: { ...travel, onSaveWithWarning: isEditMode && onSave ? () => { void handleSave(true); } : undefined,
      warningChanges: buildForceSaveChanges(shoot, travel.payload, servicesList, editPhotographers) },
    state: {
      propertyYearBuiltEdit,
      propertyTypeEdit,
      serviceEditorProps: { ...serviceEditors, canAssignServiceEditors },
      ...serviceEditors,
      canAssignServiceEditors,
      editedShoot,
      clients,
      selectedClientId,
      clientSearchOpen,
      editPhotographers: safeEditPhotographers,
      selectedPhotographerIdEdit,
      photographerSearchOpen,
      perCategoryPhotographers,
      perCategoryPopoverOpen,
      servicesList,
      selectedServiceIds,
      servicePrices,
      serviceQuantities,
      servicePhotographerPays,
      serviceSchedules,
      serviceDialogOpen,
      serviceChangeIntent,
      hasNewServices,
      servicePanelCategory,
      serviceModalSearch,
      isCompServiceMode,
      selectedCompSourceServiceIds,
      compServiceSchedules,
      compServicePhotographers,
      compReasonCode,
      compReasonNote,
      compClientPays,
      payCompPhotographer,
      payCompSalesRep,
      presenceOption,
      lockboxCode,
      lockboxLocation,
      accessContactName,
      accessContactPhone,
      propertyMetricsEdit,
      addressInput,
      assignPhotographerOpen,
      selectedPhotographerId,
      photographerPickerContext,
      photographers,
      searchQuery,
      sortBy,
      showAllPhotographers,
      isCalculatingDistances,
      isLoadingAvailability,
      photographerRoster, pickerAvailability,
    },
    actions: {
      setPropertyYearBuiltEdit,
      setPropertyTypeEdit,
      updateServiceEditor: serviceEditors.updateServiceEditor,
      setSelectedClientId,
      setClientSearchOpen,
      setSelectedPhotographerIdEdit,
      setPhotographerSearchOpen,
      setPerCategoryPhotographers: (value: Parameters<typeof setPerCategoryPhotographers>[0]) => { servicePlanTouchedRef.current = true; setPerCategoryPhotographers(value); },
      setPerCategoryPopoverOpen,
      setServicePrices: (value: Parameters<typeof setServicePrices>[0]) => { servicePlanTouchedRef.current = true; setServicePrices(value); },
      setServicePhotographerPays: (value: Parameters<typeof setServicePhotographerPays>[0]) => { servicePlanTouchedRef.current = true; setServicePhotographerPays(value); },
      updateServiceSchedule,
      applyServiceScheduleToAll,
      applyCompServiceScheduleToAll,
      setServiceDialogOpen,
      setServiceChangeIntent,
      setServicePanelCategory,
      setServiceModalSearch,
      setCompServiceMode,
      toggleCompServiceSelection,
      updateCompServiceSchedule,
      setCompReasonCode,
      setCompReasonNote,
      setCompClientPays,
      setPayCompPhotographer,
      setPayCompSalesRep,
      setPresenceOption,
      setLockboxCode,
      setLockboxLocation,
      setAccessContactName,
      setAccessContactPhone,
      setPropertyMetricsEdit,
      setAddressInput,
      setAssignPhotographerOpen: (open: boolean) => { if (!open || canReassignPhotographer) setAssignPhotographerOpen(open); },
      setSelectedPhotographerId,
      setSearchQuery,
      setSortBy,
      setShowAllPhotographers,
      updateField,
      handleSave,
      handleCancel,
      clearAddressDerivedState,
      handleAddressSelect,
      resolveServicePrice,
      toggleServiceSelection,
      updateServiceQuantity,
      resolvePhotographerDetails,
      closePhotographerPicker,
      openEditPhotographerPicker,
      handleAssignPhotographer,
      formatLocationLabel,
      buildAvailabilitySegments,
      formatAvailabilitySummary,
    },
    photographerAssignments,
    isAdminOrRep,
    effectiveSqft,
    serviceCategoryOptions,
    panelServices,
    compSourceServiceOptions,
    filteredAndSortedPhotographers,
    editModePhotographerRows,
  };
}

export type {
  AddressDetailsForLookup,
  ClientOption,
  PhotographerPickerOption,
  ServiceCategoryOption,
  ServiceOption,
};
