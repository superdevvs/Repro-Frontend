import { TravelFeasibilityPanel } from '@/features/travel/TravelFeasibilityPanel';
import { canClientOpenIguide } from '@/components/shoots/details/shootClientReleaseAccess';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { withShootUnitOverview } from '@/features/shoot-units/withShootUnitOverview';
import { ShootNotesTab } from '@/components/dashboard/ShootNotesTab';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Checkbox } from '@/components/ui/checkbox';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Switch } from '@/components/ui/switch';
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ClockIcon, MapPinIcon, UserIcon, PhoneIcon, MailIcon, CameraIcon, Sun, CloudRain, Cloud, Snowflake, UserPlus, Search, ArrowUpDown, MapPin, Save, XCircle, X, Key, UserCheck, Link2, BedDouble, ShowerHead, Ruler, Check, Star } from 'lucide-react';
import { InlineSpinner as Loader2 } from '@/components/ui/inline-spinner';
import { ShootData } from '@/types/shoots';
import { WeatherInfo } from '@/services/weatherService';
import { useToast } from '@/hooks/use-toast';
import { useEditorRates } from '@/hooks/useEditorRates';
import { API_BASE_URL } from '@/config/env';
import { useAuth } from '@/components/auth';
import { calculateDistance, getCoordinatesFromAddress } from '@/utils/distanceUtils';
import { cn } from '@/lib/utils';
import { getStateFullName } from '@/utils/stateUtils';
import { useUserPreferences } from '@/contexts/UserPreferencesContext';
import { formatAreaRate, hasAreaPricing, hasValidPricingArea, getServicePricingForSqft, resolveBookedPhotographerUnitPay } from '@/utils/servicePricing';
import type { AreaPricingFields, ServiceWithPricing } from '@/utils/servicePricing';
import {
  getShootPhotographerAssignmentGroups,
  normalizeShootServiceCategoryKey,
} from '@/utils/shootPhotographerAssignments';
import { to12Hour } from '@/utils/availabilityUtils';
import AddressLookupField from '@/components/AddressLookupField';
import { buildNormalizedPropertyDetails } from '@/utils/addressLookup';
import { getShootStreetAddress } from '@/components/shoots/details/shootDetailsModalHelpers';
import { getAdoptedShootSchedule } from '@/utils/shootSchedule';
import { setNestedDraftValue } from './overview/draftUtils';
import { MediaLinksSection } from './overview/MediaLinksSection';
import { OverviewVideoEmbedsSection } from './overview/OverviewVideoEmbedsSection';
import { isVideoOnlyEditorOnShoot } from '@/utils/shootEditorAssignments';
import { canEditVideoTours } from './tours/videoTourAccess';
import { useShootUnitScope } from '@/features/shoot-units/useShootUnitScope';
import { projectUnitTour } from '@/features/shoot-units/unitTourData';
import { OverviewAccessDescription, OverviewAccessSection } from './overview/OverviewAccessSection';
import { OverviewClientSection } from './overview/OverviewClientSection';
import { OverviewPaymentSummarySection } from './overview/OverviewPaymentSummarySection';
import { OverviewPhotographerPickerDialog } from './overview/OverviewPhotographerPickerDialog';
import { toValidMapCoordinates } from '@/components/shoots/history/shootHistoryCoordinates';
import { OverviewPropertyLocationSection } from './overview/OverviewPropertyLocationSection';
import { OverviewServicesTableSection } from './overview/OverviewServicesTableSection';
import { StripePaymentDialog } from '@/components/payments/StripePaymentDialog';
import {
  findMatchingEditorRate,
  getBookedEditorPhotoCount,
  isPhotoServiceName,
} from '@/utils/editorRates';
import { useShootOverviewEditor } from './overview/useShootOverviewEditor';
import { normalizeBookingQuantity } from '@/utils/bookedServiceQuantity';
import { getNormalizedIguideSync, normalizePropertyDetails } from '@/utils/shootTourData';
import { formatPropertyMetricValue, getBathroomMetricDisplay } from '@/utils/shootPropertyDisplay';
import { getShootServiceItems } from '@/utils/shootServiceItems';
import { isShootFullyDelivered } from '@/utils/shootDeliveryProgress';
import { buildShootPaymentDialogModel } from '@/utils/shootPaymentDialogModel';
import { getVisibleClientContact } from '@/utils/clientContactVisibility';
import { finalizeShootWithProgressToast } from '@/components/shoots/finalize/finalizeShootWithProgressToast';
import { useNavigate } from 'react-router-dom';
import { HistoricalImportSummary } from '@/components/shoots/details/HistoricalImportSummary';
import { StandingEditorNotesCard } from '@/components/dashboard/StandingEditorNotesCard';
import { CompReshootOverviewStrip } from '@/features/complimentary-reshoots/CompReshootOverviewStrip';
import { ClientDeliveryNotice } from './media/ClientDeliveryNotice';
import { DeliveryAttachmentDownloads } from '../details/DeliveryAttachmentDownloads';
import { DeliveryAttachmentsDialog } from './media/DeliveryAttachmentsDialog';
import { canManageDeliveryAttachments } from '../details/shootDeliveryAttachments';
import { useShootDownloadAction } from '../details/useShootDownloadAction';
import { isComplimentaryReshootEnabled } from '@/features/complimentary-reshoots/featureFlag';

const serviceCurrencyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 2,
});

const toSafeNumber = (value: unknown) => {
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue : 0;
};

const asRecord = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' ? value as Record<string, unknown> : {};

const optionalString = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() ? value : undefined;

const isWeatherIcon = (value: unknown): value is WeatherInfo['icon'] =>
  value === 'sunny' || value === 'cloudy' || value === 'rainy' || value === 'snowy';

type FeaturedShootState = {
  approved: boolean;
  pending: boolean;
};

const resolveFeaturedShootState = (shoot?: Partial<ShootData> | null): FeaturedShootState => {
  const snakeCaseValue = shoot?.is_featured;
  const camelCaseValue = shoot?.isFeatured;
  const approved = snakeCaseValue !== undefined && snakeCaseValue !== null
    ? Boolean(snakeCaseValue)
    : Boolean(camelCaseValue);

  const explicitPending = shoot?.featuredPending ?? shoot?.featured_pending;
  const pendingValue = explicitPending !== undefined
    ? Boolean(explicitPending)
    : String(shoot?.featuredStatus ?? shoot?.featured_status ?? '').toLowerCase() === 'pending';
  const requestedAt = shoot?.featuredRequestedAt ?? shoot?.featured_requested_at;

  return {
    approved,
    pending: !approved && Boolean(pendingValue || requestedAt),
  };
};

const isFeaturedShootSwitchOn = (state: FeaturedShootState) => state.approved || state.pending;

const resolveFeaturedShootRequestToast = (state: FeaturedShootState) => {
  if (state.approved) {
    return {
      title: 'Featured Shoot enabled',
      description: 'This shoot is approved for the public featured feed.',
    };
  }

  if (state.pending) {
    return {
      title: 'Featured request sent',
      description: 'An admin can approve it from Shoot History.',
    };
  }

  return {
    title: 'Featured Shoot removed',
    description: 'Featured placement was cleared.',
  };
};

type ServiceOption = AreaPricingFields & {
  id: string;
  name: string;
  price?: number;
  pricing_type?: 'fixed' | 'variable';
  allow_multiple?: boolean;
  sqft_ranges?: Array<{ sqft_from: number; sqft_to: number; duration: number | null; price: number; photographer_pay: number | null }>;
  description?: string;
  category?: { id?: string; name?: string } | string | null;
  photographer_pay?: number | null;
  duration?: number | null;
  [key: string]: unknown;
};

const normalizePricingService = (value: unknown): ServiceWithPricing => {
  const service = asRecord(value);
  const sqftRanges = Array.isArray(service.sqft_ranges)
    ? service.sqft_ranges.flatMap((rangeValue) => {
        const range = asRecord(rangeValue);
        const sqftFrom = Number(range.sqft_from);
        const sqftTo = Number(range.sqft_to);
        const price = Number(range.price);
        if (!Number.isFinite(sqftFrom) || !Number.isFinite(sqftTo) || !Number.isFinite(price)) return [];
        const duration = Number(range.duration);
        const photographerPay = Number(range.photographer_pay);
        const photoCount = Number(range.photo_count);
        return [{
          sqft_from: sqftFrom,
          sqft_to: sqftTo,
          duration: Number.isFinite(duration) ? duration : null,
          price,
          photographer_pay: Number.isFinite(photographerPay) ? photographerPay : null,
          photo_count: Number.isFinite(photoCount) ? photoCount : null,
        }];
      })
    : [];
  const rawPrice = service.price;
  return {
    ...service,
    id: typeof service.id === 'number' || typeof service.id === 'string' ? service.id : '',
    name: optionalString(service.name) || optionalString(service.label) || 'Service',
    price: typeof rawPrice === 'number' || typeof rawPrice === 'string' ? rawPrice : 0,
    pricing_type: service.pricing_type === 'variable' ? 'variable' : 'fixed',
    sqft_ranges: sqftRanges,
  };
};

type ServiceCategoryOption = {
  id: string;
  name: string;
  count: number;
};

type PhotographerPickerContext = {
  source: 'edit';
  categoryKey?: string;
  categoryName?: string;
} | null;

type AddressDetailsForLookup = {
  formatted_address?: string;
  address?: string;
  city?: string;
  state?: string;
  zip?: string;
  bedrooms?: number;
  bathrooms?: number;
  sqft?: number;
  mls_id?: string;
  price?: number;
  lot_size?: number;
  year_built?: number;
  property_type?: string;
  zpid?: string;
  source?: string;
  confidence?: number;
  field_sources?: Record<string, string>;
  property_source_chain?: string[];
  property_details?: Record<string, unknown>;
  latitude?: number;
  longitude?: number;
};

type PhotographerPickerOption = {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  address?: string;
  city?: string;
  state?: string;
  zip?: string;
  distance?: number;
  distanceFrom?: 'home' | 'previous_shoot';
  previousShootId?: number;
  originAddress?: {
    address?: string;
    city?: string;
    state?: string;
    zip?: string;
  };
  availabilitySlots?: Array<{ start_time: string; end_time: string }>;
  netAvailableSlots?: Array<{ start_time: string; end_time: string }>;
  hasAvailability?: boolean;
  shootsCountToday?: number;
};

const slugify = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'uncategorized';

const normalizeCategoryName = (value?: string) => {
  const normalized = (value || '').trim().toLowerCase();
  if (normalized === 'photo' || normalized === 'photos') return 'photos';
  return normalized;
};

const deriveServiceCategoryId = (service: ServiceOption) => {
  const categoryName = typeof service.category === 'string'
    ? service.category
    : service.category?.name;
  const normalizedName = normalizeCategoryName(categoryName);
  if (normalizedName === 'photos') return 'photos';
  if (!service.category) return 'uncategorized';
  if (typeof service.category === 'string') return slugify(normalizedName || service.category);
  if (typeof service.category === 'object') {
    if (service.category.id) return String(service.category.id);
    if (service.category.name) return slugify(normalizedName || service.category.name);
  }
  return 'uncategorized';
};

const deriveServiceCategoryName = (service: ServiceOption) => {
  const categoryName = typeof service.category === 'string'
    ? service.category
    : service.category?.name;
  const normalizedName = normalizeCategoryName(categoryName);
  if (normalizedName === 'photos') return 'Photos';
  if (!service.category) return 'Uncategorized';
  if (typeof service.category === 'string') return service.category;
  return service.category.name || 'Uncategorized';
};

const mapPhotographerPickerOption = (value: unknown): PhotographerPickerOption => {
  const photographer = asRecord(value);
  const metadata = asRecord(photographer.metadata);
  return {
    id: String(photographer.id ?? ''),
    name: optionalString(photographer.name) || 'Unknown',
    email: optionalString(photographer.email) || '',
    avatar: optionalString(photographer.avatar)
      || optionalString(photographer.profile_image)
      || optionalString(photographer.profile_photo_url),
    address: optionalString(photographer.address)
      || optionalString(metadata.address)
      || optionalString(metadata.homeAddress),
    city: optionalString(photographer.city) || optionalString(metadata.city),
    state: optionalString(photographer.state) || optionalString(metadata.state),
    zip: optionalString(photographer.zip)
      || optionalString(photographer.zipcode)
      || optionalString(metadata.zip)
      || optionalString(metadata.zipcode),
  };
};

export interface ShootDetailsOverviewTabProps {
  onOpenMedia?: (target: import('./media/serviceMediaTarget').ServiceMediaTarget) => void;
  shoot: ShootData;
  isAdmin: boolean;
  isRep: boolean;
  isPhotographer: boolean;
  isEditor: boolean;
  isClient: boolean;
  isClientReleaseLocked?: boolean;
  shouldHideClientDetails?: boolean;
  role: string;
  onShootUpdate: () => void | Promise<ShootData | null>;
  weather?: WeatherInfo | null;
  isEditMode?: boolean;
  isUnitSwitchDisabled?: boolean;
  unitSelector?: React.ReactNode;
  unitAccessNotes?: string;
  onSave?: (updates: Partial<ShootData>, onTravelFailure?: (data: unknown) => void) => void;
  onCancel?: () => void;
  onRegisterEditActions?: (actions: { save: () => void; cancel: () => void }) => void;
  /**
   * When the modal is opened from the "Booking Needs Review" notification this
   * is set to `schedule_assignments` so the overview tab scrolls to / surfaces
   * the External Booking Mapping panel.
   */
  initialFocus?: 'schedule_assignments';
}

export const ShootDetailsOverviewTab = withShootUnitOverview(ShootDetailsOverviewTabContent);
function ShootDetailsOverviewTabContent({
  onOpenMedia,
  shoot,
  isAdmin,
  isRep,
  isPhotographer,
  isEditor,
  isClient,
  isClientReleaseLocked = false,
  shouldHideClientDetails = false,
  role,
  onShootUpdate,
  weather,
  isEditMode = false,
  onSave,
  onCancel,
  onRegisterEditActions,
  initialFocus,
  unitSelector,
  unitAccessNotes,
}: ShootDetailsOverviewTabProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const canEditServicePlan = shoot.canManageBooking === true;
  const canEditAppointments = canEditServicePlan && shoot.canEditAppointment === true;
  const canReassignPhotographer = canEditAppointments && shoot.canReassignPhotographer === true;
  const tourScope = useShootUnitScope(shoot);
  const canAccessVideoTourEmbeds = canEditVideoTours(shoot, { ...user, role }, tourScope.unit?.id);
  const videoLinksShoot = tourScope.unit ? projectUnitTour(shoot, tourScope.unit) : shoot;
  const { toast } = useToast();
  const { activeDownload, downloadBusy, runDownload } = useShootDownloadAction();
  const hasReleasedDeliveryFiles = shoot.has_released_delivery_attachments === true;
  const canUploadDeliveryFiles = shoot.canManageShootActions === true && canManageDeliveryAttachments(role, isClient);
  const shootRecord = asRecord(shoot);
  const { formatTemperature, formatTime: formatTimePreference, formatDate: formatDatePreference } = useUserPreferences();
  const [featuredShootState, setFeaturedShootState] = useState<FeaturedShootState>(() => resolveFeaturedShootState(shoot));
  const [isSavingFeaturedShoot, setIsSavingFeaturedShoot] = useState(false);
  const [isPaymentDialogOpen, setIsPaymentDialogOpen] = useState(false);
  const [deliveringServiceItemId, setDeliveringServiceItemId] = useState<string | null>(null);

  const {
    state: {
      editedShoot,
      clients,
      selectedClientId,
      clientSearchOpen,
      selectedPhotographerIdEdit,
      perCategoryPhotographers,
      serviceEditorProps,
      servicesList,
      selectedServiceIds,
      servicePrices,
      serviceQuantities,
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
      propertyYearBuiltEdit,
      addressInput,
      assignPhotographerOpen,
      selectedPhotographerId,
      photographerPickerContext,
      searchQuery,
      sortBy,
      showAllPhotographers,
      isCalculatingDistances,
      isLoadingAvailability, photographerRoster, pickerAvailability,
    },
    actions: {
      setSelectedClientId,
      setClientSearchOpen,
      setSelectedPhotographerIdEdit,
      setPerCategoryPhotographers,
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
      setPropertyYearBuiltEdit,
      setAddressInput,
      setAssignPhotographerOpen,
      setSelectedPhotographerId,
      setSearchQuery,
      setSortBy,
      setShowAllPhotographers,
      updateField,
      clearAddressDerivedState,
      handleAddressSelect,
      toggleServiceSelection,
      updateServiceQuantity,
      updateServiceSchedule,
      applyServiceScheduleToAll,
      applyCompServiceScheduleToAll,
      resolvePhotographerDetails,
      closePhotographerPicker,
      openEditPhotographerPicker,
      handleAssignPhotographer,
      formatLocationLabel,
      buildAvailabilitySegments,
      formatAvailabilitySummary,
    },
    photographerAssignments,
    effectiveSqft,
    serviceCategoryOptions,
    panelServices,
    compSourceServiceOptions,
    filteredAndSortedPhotographers,
    editModePhotographerRows, travel,
  } = useShootOverviewEditor({
    shoot,
    isAdmin,
    role,
    isEditMode,
    canEditServicePlan,
    canEditAppointments, canReassignPhotographer,
    onShootUpdate,
    onSave,
    onCancel,
    onRegisterEditActions,
    toast,
  });

  useEffect(() => {
    setFeaturedShootState(resolveFeaturedShootState(shoot));
  }, [shoot]);

  const isAssignedPhotographer = Boolean(
    isPhotographer &&
    user?.id != null &&
    String(shoot.photographer?.id ?? shootRecord.photographer_id ?? '') === String(user.id),
  );

  const handleFeaturedShootToggle = async (checked: boolean) => {
    const previousValue = featuredShootState;
    setFeaturedShootState(checked ? { approved: false, pending: true } : { approved: false, pending: false });
    setIsSavingFeaturedShoot(true);

    try {
      const token = localStorage.getItem('authToken') || localStorage.getItem('token');
      const response = await fetch(`${API_BASE_URL}/api/shoots/${shoot.id}`, {
        method: 'PATCH',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ is_featured: checked }),
      });

      if (!response.ok) {
        const errorJson = await response.json().catch(() => null);
        const message =
          errorJson?.message
          || errorJson?.error
          || (errorJson?.errors ? Object.values(errorJson.errors).flat().join(' ') : null)
          || `Server ${response.status}`;
        throw new Error(message);
      }

      const json = await response.json().catch(() => null);
      const persisted = resolveFeaturedShootState((json?.data || json || { is_featured: checked }) as Partial<ShootData>);
      setFeaturedShootState(persisted);
      const refreshedShoot = await Promise.resolve(onShootUpdate());
      if (refreshedShoot) {
        setFeaturedShootState(resolveFeaturedShootState(refreshedShoot));
      }
      toast(resolveFeaturedShootRequestToast(persisted));
    } catch (error) {
      console.error('Failed to update Featured Shoot', error);
      setFeaturedShootState(previousValue);
      toast({
        title: 'Unable to update Featured Shoot',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsSavingFeaturedShoot(false);
    }
  };

  const handleOpenPaymentDialog = () => {
    if (!isClient) return;
    setIsPaymentDialogOpen(true);
  };

  const handlePaymentSuccess = () => {
    onShootUpdate();
  };

  const handleDeliverServiceItem = async (shootServiceItemId: string) => {
    if (!isAdmin) return;
    setDeliveringServiceItemId(shootServiceItemId);
    try {
      // Same shared runner as the full finalize: one progress toast covering
      // the background processes this delivery kicks off.
      await finalizeShootWithProgressToast({
        shootId: shoot.id,
        shootLabel: shoot.location?.address,
        body: {
          final_status: 'admin_verified',
          shoot_service_id: shootServiceItemId,
        },
        onRefresh: onShootUpdate,
      });
    } finally {
      setDeliveringServiceItemId(null);
    }
  };

  const formatDate = (dateString?: string | null) => {
    if (!dateString) return 'Not set';
    try {
      // Pass the raw string so the shared formatter renders the LOCAL calendar
      // day (no UTC round-trip) and the date does not drift across timezones.
      const formatted = formatDatePreference(dateString);
      return formatted || 'Not set';
    } catch {
      return 'Not set';
    }
  };

  const formatTime = (timeString?: string | null) => {
    if (!timeString) return 'Not set';
    // Use the user preference formatter
    return formatTimePreference(timeString);
  };

  const shootWeather = asRecord(shoot.weather);
  const rawTemperature = weather?.temperature ?? shootWeather.temperature ?? shootRecord.temperature ?? null;
  const weatherDescription = weather?.description
    ?? optionalString(shootWeather.description)
    ?? optionalString(shootWeather.summary)
    ?? optionalString(shootRecord.weather_description)
    ?? null;
  const rawWeatherIcon = weather?.icon ?? shootWeather.icon ?? shootRecord.weather_icon;
  const weatherIcon = isWeatherIcon(rawWeatherIcon) ? rawWeatherIcon : undefined;
  const formattedTemperature = useMemo(() => {
    // Prefer explicit C/F pair from WeatherInfo
    if (weather && typeof weather.temperatureC === 'number') {
      return formatTemperature(weather.temperatureC, weather.temperatureF);
    }
    if (rawTemperature === null || rawTemperature === undefined) return null;
    const num = typeof rawTemperature === 'number' ? rawTemperature : parseInt(String(rawTemperature).match(/-?\d+/)?.[0] ?? '', 10);
    if (Number.isFinite(num)) return formatTemperature(num);
    return `${rawTemperature}`;
  }, [weather, rawTemperature, formatTemperature]);
  const hasWeatherDetails = Boolean(formattedTemperature || weatherDescription);

  // Adopted schedule under Location weather: shoot-level fields BE syncs from
  // services (SoT). Read-only — no duplicate shoot-level date/time editor.
  const adoptedSchedule = useMemo(() => getAdoptedShootSchedule(shoot), [shoot]);
  const adoptedDateLabel = adoptedSchedule.date ? formatDate(adoptedSchedule.date) : '';
  const adoptedTimeLabel =
    adoptedSchedule.time && adoptedSchedule.time !== 'TBD'
      ? formatTime(adoptedSchedule.time)
      : '';
  const adoptedScheduleDisplay =
    adoptedDateLabel && adoptedDateLabel !== 'Not set'
      ? (adoptedTimeLabel && adoptedTimeLabel !== 'Not set'
          ? `${adoptedDateLabel} · ${adoptedTimeLabel}`
          : adoptedDateLabel)
      : null;

  const getLocationAddress = () => getShootStreetAddress(shoot) || 'Not set';

  // Get location city/state/zip
  const getLocationDetails = () => {
    const city = shoot.location?.city || optionalString(shootRecord.city) || '';
    const state = shoot.location?.state || optionalString(shootRecord.state) || '';
    const zip = shoot.location?.zip || optionalString(shootRecord.zip) || '';
    return { city, state, zip };
  };

  // Get services - handle different data structures
  const getServices = () => {
    if (Array.isArray(shoot.services) && shoot.services.length > 0) {
      return shoot.services;
    }
    // Check if service is a single object
    if (shootRecord.service) {
      const service = shootRecord.service;
      if (typeof service === 'string') return [service];
      if (Array.isArray(service)) return service;
      const serviceName = optionalString(asRecord(service).name);
      if (serviceName) return [serviceName];
    }
    // Check if services is a string
    if (typeof shoot.services === 'string' && shoot.services) {
      return [shoot.services];
    }
    return [];
  };

  const getServiceQuantity = (value: unknown) => {
    if (!value || typeof value === 'string') return 1;
    const service = asRecord(value);
    const category = service.category;
    const categoryName = String(
      asRecord(category).name ??
      service.category_name ??
      (typeof category === 'string' ? category : '') ??
      '',
    ).toLowerCase();
    const isPhotoCategory = categoryName === 'photo' || categoryName === 'photos';
    const serviceWithPricing = normalizePricingService(service);
    const pricingInfo =
      numericBaseSqft && serviceWithPricing.pricing_type === 'variable' && serviceWithPricing.sqft_ranges?.length
        ? getServicePricingForSqft(serviceWithPricing, numericBaseSqft)
        : null;
    const pivot = asRecord(service.pivot);
    const rawQuantity =
      (isPhotoCategory
        ? pricingInfo?.matchedRange?.photo_count ??
          service.photo_count ??
          service.photoCount ??
          pivot.photo_count
        : undefined) ??
      service.quantity ??
      pivot.quantity ??
      service.qty ??
      service.count;
    const parsedQuantity = Number(rawQuantity);
    return Number.isFinite(parsedQuantity) && parsedQuantity > 0 ? parsedQuantity : 1;
  };

  const formatServiceLabel = (value: unknown) => {
    const service = asRecord(value);
    const baseName = typeof value === 'string'
      ? value
      : optionalString(service.name) || optionalString(service.label) || 'Service';
    const quantity = normalizeBookingQuantity(service.quantity ?? asRecord(service.pivot).quantity);
    return quantity > 1 ? `${baseName} x${quantity}` : baseName;
  };

  const getServiceCountBadge = (service: unknown) => {
    if (isClient) return null;
    const quantity = getServiceQuantity(service);
    return quantity > 1 ? `x${quantity}` : null;
  };

  const services = getServices();
  const paymentDialogModel = useMemo(
    () => buildShootPaymentDialogModel(shoot),
    [shoot],
  );
  const paymentShootServices = paymentDialogModel?.shootServices ?? [];
  const serviceItems = useMemo(() => getShootServiceItems(shoot), [shoot]);
  const paymentServiceItems = paymentDialogModel?.serviceItems ?? [];
  const visibleClient = getVisibleClientContact({
    client: shoot.client,
    role,
    shoot,
    shouldHideClientDetails,
  });

  const { rates: editorRates } = useEditorRates(user?.id, {
    enabled: isEditor && Boolean(user?.id),
  });

  const getEditorServicePayout = (
    service: ServiceOption | Record<string, unknown>,
  ) => {
    const serviceName = String(service.name ?? '');
    const matchedRate = findMatchingEditorRate(service, editorRates);
    if (!matchedRate || matchedRate.rate <= 0) {
      return 0;
    }

    const quantity = Math.max(1, getServiceQuantity(service));
    const bookedPhotoCount = getBookedEditorPhotoCount(service);
    const photoCount =
      bookedPhotoCount ||
      toSafeNumber(shoot.editedPhotoCount) ||
      toSafeNumber(shoot.expectedFinalCount) ||
      quantity;

    if (isPhotoServiceName(serviceName) || bookedPhotoCount > 0) {
      return photoCount * matchedRate.rate;
    }

    return quantity * matchedRate.rate;
  };

  const getServiceDisplayPrice = (service: ServiceOption) => {
    const serviceWithPrice: ServiceWithPricing = { ...service, price: service.price ?? 0 };
    const hasSqftRanges = Array.isArray(service.sqft_ranges) && service.sqft_ranges.length > 0;
    const pricingInfo = (isEditMode && hasAreaPricing(service)) || (effectiveSqft && service.pricing_type === 'variable' && hasSqftRanges)
      ? getServicePricingForSqft(serviceWithPrice, effectiveSqft)
      : null;
    const bookedOrAdjustedPrice = servicePrices[String(service.id)];
    if (isEditMode && !isEditor && !isPhotographer && hasAreaPricing(service) && !hasValidPricingArea(effectiveSqft) && !bookedOrAdjustedPrice) {
      return formatAreaRate(service);
    }
    const amount = isEditor
      ? getEditorServicePayout(service)
      : isPhotographer
        ? resolveBookedPhotographerUnitPay(service, pricingInfo?.photographerPay)
        : bookedOrAdjustedPrice !== undefined && bookedOrAdjustedPrice !== ''
          ? Number(bookedOrAdjustedPrice)
          : pricingInfo?.price ?? Number(service.price ?? 0);
    const quantity = isEditMode ? (serviceQuantities[String(service.id)] ?? 1) : normalizeBookingQuantity(service.quantity ?? asRecord(service.pivot).quantity);
    const total = isEditor ? amount : amount * quantity;
    return serviceCurrencyFormatter.format(Number.isFinite(total) ? total : 0);
  };

  const getServiceCategoryBadgeName = (service: ServiceOption) => {
    const categoryName = deriveServiceCategoryName(service);
    return categoryName !== 'Uncategorized' ? categoryName : null;
  };
  const locationDetails = getLocationDetails();
  
  // Get property details - handle both camelCase and snake_case
  const propertyDetails = normalizePropertyDetails(shoot);
  const baseBeds = propertyDetails?.bedrooms;
  const baseBaths = propertyDetails?.bathrooms;
  const baseSqft = propertyDetails?.sqft;
  const numericBaseSqft =
    baseSqft === '' || baseSqft === null || baseSqft === undefined
      ? null
      : Number.isFinite(Number(baseSqft))
        ? Number(baseSqft)
        : null;
  const iguideSync = getNormalizedIguideSync(shoot);
  const iguideTourUrl = !isClient || canClientOpenIguide(shoot) ? iguideSync.url : '';
  const iguideFloorplans = iguideSync.floorplans;
  const iguideLastSyncedAt = iguideSync.lastSyncedAt;
  const iguidePropertyId = iguideSync.propertyId;

  const metricDisplayValues = {
    beds: isEditMode ? propertyMetricsEdit.beds : baseBeds,
    baths: isEditMode ? propertyMetricsEdit.baths : baseBaths,
    sqft: isEditMode ? propertyMetricsEdit.sqft : baseSqft,
  };

  const bathroomDisplay = !isEditMode
    ? getBathroomMetricDisplay(metricDisplayValues.baths)
    : null;

  const propertyMetrics = [
    {
      label: 'Beds',
      icon: BedDouble,
      value: formatPropertyMetricValue(metricDisplayValues.beds),
    },
    {
      label: bathroomDisplay?.label ?? 'Baths',
      icon: ShowerHead,
      value: bathroomDisplay?.value ?? formatPropertyMetricValue(metricDisplayValues.baths),
    },
    {
      label: 'Sqft',
      icon: Ruler,
      value: formatPropertyMetricValue(metricDisplayValues.sqft),
    },
  ];

  const paymentTotalPaid = paymentDialogModel?.totalPaid ?? (Number(shoot.payment?.totalPaid) || 0);
  const paymentTotalQuote = paymentDialogModel?.totalQuote ?? (Number(shoot.payment?.totalQuote) || 0);
  const paymentBalance = Math.max(paymentTotalQuote - paymentTotalPaid, 0);

  const renderWeatherIcon = (icon?: string) => {
    switch (icon) {
      case 'sunny':
        return <Sun size={14} className="text-muted-foreground" />;
      case 'rainy':
        return <CloudRain size={14} className="text-muted-foreground" />;
      case 'snowy':
        return <Snowflake size={14} className="text-muted-foreground" />;
      default:
        return <Cloud size={14} className="text-muted-foreground" />;
    }
  };


  return (
    <div className="space-y-2">
      <HistoricalImportSummary shoot={shoot} />
      {!isEditMode && (isAdmin || isRep || isEditor || role === 'editing_manager') && (
        <StandingEditorNotesCard shootId={shoot.id} value={shoot.standingEditorNotes} canManage={false} overview />
      )}
      {!isEditMode && iguideTourUrl && <a href={iguideTourUrl} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between gap-3 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-primary hover:bg-primary/10"><span className="flex items-center gap-3"><Link2 className="h-5 w-5" /><span><strong className="block text-sm">Open iGuide</strong><span className="block text-[11px] text-muted-foreground">{iguideFloorplans.length ? `${iguideFloorplans.length} floorplan${iguideFloorplans.length === 1 ? '' : 's'} · ` : ''}Check tour availability with the provider</span></span></span><Link2 className="h-4 w-4" /></a>}
      <CompReshootOverviewStrip
        shoot={shoot}
        role={role}
        onOpenShoot={(shootId) => navigate(`/shoots/${encodeURIComponent(shootId)}`)}
      />
      {isClient && !isEditMode && <ClientDeliveryNotice shoot={shoot} onPayNow={handleOpenPaymentDialog} />}
      <OverviewPropertyLocationSection
        unitSelector={unitSelector}
        isEditMode={isEditMode}
        propertyMetrics={propertyMetrics}
        propertyMetricsEdit={propertyMetricsEdit}
        setPropertyMetricsEdit={setPropertyMetricsEdit}
        propertyYearBuiltEdit={propertyYearBuiltEdit}
        setPropertyYearBuiltEdit={setPropertyYearBuiltEdit}
        addressInput={addressInput}
        setAddressInput={setAddressInput}
        editedShoot={editedShoot}
        shoot={shoot}
        updateField={updateField}
        clearAddressDerivedState={clearAddressDerivedState}
        handleAddressSelect={handleAddressSelect}
        getLocationAddress={getLocationAddress}
        locationDetails={locationDetails}
        hasWeatherDetails={hasWeatherDetails}
        formattedTemperature={formattedTemperature}
        weatherDescription={weatherDescription}
        weatherIcon={renderWeatherIcon(weatherIcon)}
        adoptedScheduleDisplay={adoptedScheduleDisplay}
        bottomSlot={!isEditor && !isEditMode ? <OverviewAccessDescription propertyDetails={propertyDetails} unitAccessNotes={unitAccessNotes} /> : undefined}
        rightSlot={
          !isEditor ? (
            <OverviewAccessSection
              unitAccessNotes={unitAccessNotes}
              isEditMode={isEditMode}
              propertyDetails={propertyDetails}
              presenceOption={presenceOption}
              setPresenceOption={setPresenceOption}
              lockboxCode={lockboxCode}
              setLockboxCode={setLockboxCode}
              lockboxLocation={lockboxLocation}
              setLockboxLocation={setLockboxLocation}
              accessContactName={accessContactName}
              setAccessContactName={setAccessContactName}
              accessContactPhone={accessContactPhone}
              setAccessContactPhone={setAccessContactPhone}
            />
          ) : undefined
        }
      />
      <OverviewServicesTableSection
        onOpenMedia={onOpenMedia}
        role={role}
        isEditMode={isEditMode && canEditServicePlan}
        canEditAppointments={canEditAppointments}
        canReassignPhotographer={canReassignPhotographer}
        shoot={shoot}
        serviceItems={serviceItems}
        servicesList={servicesList}
        selectedServiceIds={selectedServiceIds}
        serviceQuantities={serviceQuantities}
        servicePrices={servicePrices}
        updateServiceQuantity={updateServiceQuantity}
        serviceSchedules={serviceSchedules}
        effectiveSqft={effectiveSqft}
        editModePhotographerRows={editModePhotographerRows}
        perCategoryPhotographers={perCategoryPhotographers}
        {...serviceEditorProps}
        selectedPhotographerIdEdit={selectedPhotographerIdEdit}
        resolvePhotographerDetails={resolvePhotographerDetails}
        toggleServiceSelection={toggleServiceSelection}
        updateServiceSchedule={updateServiceSchedule}
        applyServiceScheduleToAll={applyServiceScheduleToAll}
        openEditPhotographerPicker={openEditPhotographerPicker}
        getServiceDisplayPrice={getServiceDisplayPrice}
        getReadonlyServiceDisplayPrice={getServiceDisplayPrice}
        formatServiceLabel={formatServiceLabel}
        serviceDialogOpen={serviceDialogOpen}
        serviceChangeIntent={hasNewServices ? serviceChangeIntent : undefined}
        onServiceChangeIntentChange={setServiceChangeIntent}
        setServiceDialogOpen={setServiceDialogOpen}
        serviceModalSearch={serviceModalSearch}
        setServiceModalSearch={setServiceModalSearch}
        servicePanelCategory={servicePanelCategory}
        setServicePanelCategory={setServicePanelCategory}
        panelServices={panelServices}
        isClient={isClient}
        isPhotographer={isPhotographer}
        isEditor={isEditor}
        isAdmin={['admin', 'superadmin', 'super_admin'].includes(role.trim().toLowerCase())}
        complimentary={isComplimentaryReshootEnabled && ['admin', 'superadmin', 'super_admin'].includes(role.trim().toLowerCase()) ? {
          enabled: isCompServiceMode,
          onEnabledChange: setCompServiceMode,
          sourceServices: compSourceServiceOptions,
          selectedSourceServiceIds: selectedCompSourceServiceIds,
          schedules: compServiceSchedules,
          photographerIds: compServicePhotographers,
          reasonCode: compReasonCode,
          onReasonCodeChange: setCompReasonCode,
          reasonNote: compReasonNote,
          onReasonNoteChange: setCompReasonNote,
          clientPays: compClientPays,
          onClientPaysChange: setCompClientPays,
          payPhotographer: payCompPhotographer,
          onPayPhotographerChange: setPayCompPhotographer,
          paySalesRep: payCompSalesRep,
          onPaySalesRepChange: setPayCompSalesRep,
          hasSalesRep: Boolean(shoot.client?.rep?.id ?? shoot.rep?.id),
          toggleServiceSelection: toggleCompServiceSelection,
          updateServiceSchedule: updateCompServiceSchedule,
          applyServiceScheduleToAll: applyCompServiceScheduleToAll,
        } : undefined}
      />

      {!isEditMode && (hasReleasedDeliveryFiles || canUploadDeliveryFiles) && (
        <DeliveryAttachmentDownloads shootId={shoot.id} placement="overview" showReleasedFiles={hasReleasedDeliveryFiles}
          manageAction={canUploadDeliveryFiles ? <DeliveryAttachmentsDialog key={shoot.id} shootId={shoot.id} /> : undefined}
          busy={downloadBusy} activeDownload={activeDownload} onDownload={runDownload} />
      )}

      {isEditMode && canEditAppointments && <TravelFeasibilityPanel travel={travel} />}

      <OverviewClientSection
        shoot={shoot}
        isEditMode={isEditMode}
        isAdmin={isAdmin}
        isRep={isRep}
        isPhotographer={isPhotographer}
        isEditor={isEditor}
        isClient={isClient}
        shouldHideClientDetails={shouldHideClientDetails}
        clients={clients}
        selectedClientId={selectedClientId}
        clientSearchOpen={clientSearchOpen}
        setClientSearchOpen={setClientSearchOpen}
        setSelectedClientId={setSelectedClientId}
        updateField={updateField}
      />

      {(() => {
        const canManageFeaturedShoot = isAdmin || isRep || role === 'editing_manager';
        if (!canManageFeaturedShoot) {
          return null;
        }

        const normalizedStatus = String(
          shoot.workflowStatus
            || shootRecord.workflow_status
            || shoot.status
            || '',
        ).toLowerCase();
        const featuredAllowedStatuses = new Set(['ready', 'delivered']);
        const featuredAvailable = featuredAllowedStatuses.has(normalizedStatus);
        const normalizedRoleForFeatured = String(role ?? '').trim().toLowerCase();
        const canApproveFeaturedShoot = ['admin', 'superadmin', 'super_admin'].includes(normalizedRoleForFeatured);
        const featuredSwitchChecked = isFeaturedShootSwitchOn(featuredShootState);
        const featuredDisabled = isSavingFeaturedShoot || !featuredAvailable || (featuredShootState.approved && !canApproveFeaturedShoot);
        const featuredDescription = featuredShootState.approved
          ? 'Approved for the public homepage Projects feed.'
          : featuredShootState.pending
            ? 'Pending admin approval in Shoot History.'
            : featuredAvailable
              ? canApproveFeaturedShoot
                ? 'Approve this shoot for the public homepage Projects feed.'
                : 'Request admin approval for public featured placement.'
              : 'Available once the shoot reaches Ready or Delivered status.';

        return (
          <div className="p-2.5 border rounded-lg bg-card">
            <span className="text-[11px] font-semibold text-muted-foreground uppercase mb-1.5 block">Internal Marketing</span>
            <div className={`flex items-center justify-between gap-4 ${!featuredAvailable ? 'opacity-50' : ''}`}>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  <span>Featured Shoot</span>
                  {featuredShootState.approved ? (
                    <Badge className="h-5 gap-1 rounded-full bg-amber-500 text-[10px] font-semibold text-white">
                      <Star className="h-3 w-3" />
                      Featured
                    </Badge>
                  ) : featuredShootState.pending ? (
                    <Badge variant="outline" className="h-5 rounded-full border-amber-400/70 px-2 text-[10px] font-semibold text-amber-600 dark:text-amber-300">
                      Pending
                    </Badge>
                  ) : null}
                </div>
                <div className="text-xs text-muted-foreground mt-0.5">
                  {featuredDescription}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {isSavingFeaturedShoot ? (
                  <Loader2 className="h-4 w-4 text-muted-foreground" />
                ) : null}
                <Switch
                  checked={featuredSwitchChecked}
                  onCheckedChange={(checked: boolean) => {
                    void handleFeaturedShootToggle(checked);
                  }}
                  disabled={featuredDisabled}
                />
              </div>
            </div>
          </div>
        );
      })()}

      {/* A photo editing date must not imply that pending deliverables are complete. */}
      {!isEditor && shoot.completedDate && isShootFullyDelivered(shoot) && (
        <div className="p-2.5 border rounded-lg bg-card">
          <span className="text-[11px] font-semibold text-muted-foreground uppercase mb-1.5 block">Completion</span>
          <div className="space-y-0.5 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Completed:</span>
              <span>{formatDate(shoot.completedDate)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Video tour embeds — video editors only (video_editor_id assignee or video-capable
          editor assigned on this shoot). Hidden for admin/superadmin/EM/photo-only/etc. */}
      {canAccessVideoTourEmbeds && (
        <OverviewVideoEmbedsSection
          shoot={videoLinksShoot}
          unitId={tourScope.unit?.id}
          role={role}
          isEditor={isEditor}
          canWrite={canAccessVideoTourEmbeds}
          onShootUpdate={onShootUpdate}
        />
      )}

      {/* Media Links Card - Editor and editing manager */}
      {(isEditor || role === 'editing_manager') && (
        <MediaLinksSection
          shoot={shoot}
          isEditor={isEditor || role === 'editing_manager'}
          showShareText={role === 'editing_manager'}
          isVideoOnlyEditor={isVideoOnlyEditorOnShoot(shoot, user)}
          currentUserId={user?.id}
        />
      )}

      {/* Client-visible notes precede payment details; internal note types are
          filtered by the notes API before they reach this component. */}
      {(isClient || isPhotographer || isEditor || role === 'editing_manager') && (
        <div className="p-2.5 border rounded-lg bg-card">
          <span className="text-[11px] font-semibold text-muted-foreground uppercase mb-1.5 block">Notes</span>
          <ShootNotesTab
            shoot={shoot}
            isAdmin={isAdmin}
            isPhotographer={isPhotographer}
            role={role}
            hideEmptySections
            showStandingNote={false}
          />
        </div>
      )}

      {/* Payment Summary Card - Hidden from photographers and editors */}
      {!isPhotographer && !isEditor && (
        <OverviewPaymentSummarySection
          isEditMode={isEditMode}
          isAdmin={isAdmin}
          isRep={isRep}
          isClient={isClient}
          isClientReleaseLocked={isClientReleaseLocked}
          editedShoot={editedShoot}
          shoot={shoot}
          paymentTotalPaid={paymentTotalPaid}
          paymentBalance={paymentBalance}
          updateField={updateField}
          onPayNow={isClient ? handleOpenPaymentDialog : undefined}
          canModeratePendingIntents={isAdmin || isRep}
          onPendingIntentsChanged={onShootUpdate}
        />
      )}

      <StripePaymentDialog
        isOpen={isPaymentDialogOpen}
        onClose={() => setIsPaymentDialogOpen(false)}
        amount={paymentDialogModel?.amount ?? paymentBalance}
        shootId={paymentDialogModel?.shootId ?? shoot.id}
        shootAddress={paymentDialogModel?.shootAddress ?? shoot.location?.fullAddress ?? shoot.location?.address}
        shootServices={paymentShootServices}
        serviceItems={paymentServiceItems}
        shootDate={paymentDialogModel?.shootDate ?? shoot.scheduledDate}
        shootTime={paymentDialogModel?.shootTime ? formatTime(paymentDialogModel.shootTime) : undefined}
        clientName={paymentDialogModel?.clientName ?? visibleClient.name ?? undefined}
        clientEmail={paymentDialogModel?.clientEmail ?? visibleClient.email ?? undefined}
        totalQuote={paymentDialogModel?.totalQuote ?? shoot.payment?.totalQuote}
        totalPaid={paymentDialogModel?.totalPaid ?? shoot.payment?.totalPaid}
        onPaymentSuccess={handlePaymentSuccess}
        clientCanSubmitOfflineIntent={isClient}
        onOfflineIntentSubmitted={handlePaymentSuccess}
      />

      <OverviewPhotographerPickerDialog
        travel={travel}
        open={assignPhotographerOpen && canReassignPhotographer}
        onOpenChange={(open) => {
          if (open) {
            setAssignPhotographerOpen(true);
            return;
          }
          closePhotographerPicker();
        }}
        photographerPickerContext={photographerPickerContext}
        isEditMode={isEditMode}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        sortBy={sortBy}
        setSortBy={setSortBy}
        showAllPhotographers={showAllPhotographers}
        setShowAllPhotographers={setShowAllPhotographers}
        isCalculatingDistances={isCalculatingDistances}
        isLoadingAvailability={isLoadingAvailability}
        photographerRoster={photographerRoster}
        pickerAvailability={pickerAvailability}
        filteredAndSortedPhotographers={filteredAndSortedPhotographers}
        selectedPhotographerId={selectedPhotographerId}
        setSelectedPhotographerId={setSelectedPhotographerId}
        formatLocationLabel={formatLocationLabel}
        formatAvailabilitySummary={formatAvailabilitySummary}
        handleAssignPhotographer={handleAssignPhotographer}
        jobCoords={toValidMapCoordinates(
          shoot.location?.latitude ?? (shoot as { latitude?: number }).latitude,
          shoot.location?.longitude ?? (shoot as { longitude?: number }).longitude,
        )}
      />
    </div>
  );
}
