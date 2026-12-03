import { ServicePickerField } from '@/components/booking/ServicePickerField';
import { useTravelFeasibility } from '@/features/travel/useTravelFeasibility';
import { safelyBuildTravelPayload, shootTravelPayload } from '@/features/travel/travelPayload';
import { TravelFeasibilityPanel } from '@/features/travel/TravelFeasibilityPanel';
import { ShootUnitScopeBar } from '@/features/shoot-units/ShootUnitScope';
import { useShootUnitScope } from '@/features/shoot-units/useShootUnitScope';
import { getUnitVisitDefaults, projectShootForUnit } from '@/features/shoot-units/shootUnitData';
import { buildShootScheduleTimestamp } from '@/utils/shootScheduleSubmission';
import { buildUnitScopedUpdate } from '@/features/shoot-units/unitMutations';
import { isFinancialOnlyService, serviceAllowsPhotographerAssignment } from '@/utils/photographerAssignment';
import { normalizePropertyDetails } from '@/utils/shootTourData';
import { hasAreaPricing, hasValidPricingArea, type AreaPricingFields, type SqftRange } from '@/utils/servicePricing';
import { getBookedServiceQuantities, normalizeBookingQuantity } from '@/utils/bookedServiceQuantity';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { API_BASE_URL } from '@/config/env';
import { ShootData } from '@/types/shoots';
import { Minus, Plus } from 'lucide-react';
import {
  buildWallClockIso,
  formatDateForWallClockInput,
  formatTimeForWallClockInput,
} from '@/utils/wallClockDateTime';
import {
  getCatalogServiceEntries,
} from './addServiceInvoiceAdjustments';
import { ShootServiceMutationError, submitShootServiceMutation } from '@/utils/shootServiceMutation';

interface Service extends AreaPricingFields {
  id: number;
  name: string;
  price: number;
  category_id?: number;
  pricing_type?: 'fixed' | 'variable';
  sqft_ranges?: SqftRange[];
  photographer_required?: boolean;
  financial_only?: boolean;
  allows_photographer_assignment?: boolean;
  allow_multiple?: boolean;
}

interface AddServiceDialogProps {
  shoot: ShootData;
  onShootUpdate: () => void;
}

export function AddServiceDialog({ shoot, onShootUpdate }: AddServiceDialogProps) {
  const unitScope = useShootUnitScope(shoot);
  const scopedShoot = unitScope.isMultiUnit ? projectShootForUnit(shoot, unitScope.activeUnitId) : shoot;
  const [open, setOpen] = useState(false);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [quantity, setQuantity] = useState(1);
  const [customPrice, setCustomPrice] = useState<string>('');
  const [photographerPay, setPhotographerPay] = useState<string>('');
  const [scheduleDate, setScheduleDate] = useState<string>('');
  const [scheduleTime, setScheduleTime] = useState<string>('10:00');
  const { toast } = useToast();
  const unitVisit = unitScope.isMultiUnit ? getUnitVisitDefaults(shoot, unitScope.activeUnitId) : null;

  const selectedService = services.find(service => String(service.id) === selectedServiceId);
  const areaPriced = selectedService && hasAreaPricing(selectedService);
  const effectiveSqft = unitScope.isMultiUnit ? unitScope.unit?.sqft : Number(normalizePropertyDetails(shoot).sqft) || null;
  const needsArea = areaPriced && !hasValidPricingArea(effectiveSqft);

  const shootScheduledAt =
    (shoot as ShootData & { scheduled_at?: string }).scheduled_at ||
    (shoot as ShootData & { scheduledAt?: string }).scheduledAt ||
    shoot.scheduledDate ||
    null;
  const timeOptions = useMemo(() => {
    const options: { value: string; label: string }[] = [];
    for (let h = 5; h < 23; h++) {
      for (const m of ['00', '30']) {
        const hour = h.toString().padStart(2, '0');
        const period = h >= 12 ? 'PM' : 'AM';
        const displayHour = h > 12 ? h - 12 : h === 0 ? 12 : h;
        options.push({ value: `${hour}:${m}`, label: `${displayHour}:${m} ${period}` });
      }
    }
    return options;
  }, []);

  const fetchServices = useCallback(async () => {
    try {
      const token = localStorage.getItem('authToken') || localStorage.getItem('token');
      const res = await fetch(`${API_BASE_URL}/api/services`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      });
      if (!res.ok) throw new Error('Failed to fetch services');
      const data = await res.json();
      setServices(data.data || data || []);
    } catch (error) {
      console.error('Error fetching services:', error);
      toast({
        title: 'Error',
        description: 'Failed to load services',
        variant: 'destructive',
      });
    }
  }, [toast]);

  useEffect(() => {
    if (open) {
      fetchServices();
      const date = unitVisit?.date || formatDateForWallClockInput(shootScheduledAt);
      const time = unitVisit?.time || formatTimeForWallClockInput(shootScheduledAt);
      if (date) {
        setScheduleDate(date);
      }
      if (time) {
        setScheduleTime(time);
      }
    }
  }, [open, shootScheduledAt, unitVisit?.date, unitVisit?.time, fetchServices]);


  const adaptUnitPayload = (input: Record<string, unknown>) => unitScope.isMultiUnit && unitScope.activeUnitId ? buildUnitScopedUpdate(shoot, unitScope.activeUnitId, input) : input;
  const buildServicePayload = () => {
      const feeOnly = isFinancialOnlyService(selectedService);
      const recipient = unitVisit?.photographerId ?? scopedShoot.photographer?.id;
      const existingServiceEntries = getExistingServiceEntries();
      const bookedQuantities = getBookedServiceQuantities(scopedShoot);
      
      // Get current shoot services
      const currentServices = existingServiceEntries
        .map((s: unknown) => {
          const record = s && typeof s === 'object' ? s as Record<string, unknown> : {};
          const serviceId = resolveExistingServiceId(s);
          if (!serviceId) return null;

          return {
            id: Number(serviceId),
            quantity: normalizeBookingQuantity(bookedQuantities[serviceId]),
            photographer_pay: record.photographer_pay == null && record.photographerPay == null ? null : Number(record.photographer_pay ?? record.photographerPay),
            scheduled_at: record.scheduled_at || record.scheduledAt ? String(record.scheduled_at || record.scheduledAt) : null,
          };
        })
        .filter((service): service is {
          id: number;
          quantity: number;
          photographer_pay: number | null;
          scheduled_at: string | null;
        } => Boolean(service));

      // Add new service
      const newService: {
        id: number;
        quantity: number;
        price?: number;
        photographer_pay: number | null;
        scheduled_at: string | null;
        photographer_id?: number;
      } = {
        id: Number(selectedServiceId),
        quantity: selectedService?.allow_multiple ? normalizeBookingQuantity(quantity) : 1,
        photographer_pay: photographerPay ? parseFloat(photographerPay) : null,
        scheduled_at: feeOnly ? null : buildScheduledAtIso(scheduleDate, scheduleTime),
        ...(recipient && serviceAllowsPhotographerAssignment(selectedService) ? { photographer_id: Number(recipient) } : {}),
      };
      if (!areaPriced && customPrice.trim() !== '') {
        newService.price = parseFloat(customPrice);
      }

      const updatedServices = [...currentServices, newService];

    return adaptUnitPayload({
          services: updatedServices,
          service_items: updatedServices.map((service) => ({
            service_id: service.id,
            ...('price' in service && service.price !== undefined ? { price: service.price } : {}),
            ...('quantity' in service && service.quantity !== undefined ? { quantity: service.quantity } : {}),
            photographer_pay: service.photographer_pay ?? null,
            ...('photographer_id' in service ? { photographer_id: service.photographer_id } : {}),
            scheduled_at: service.scheduled_at || null,
          })),
        });
  };
  const handleAddService = async () => {
    if (travel.blocked) return;
    if (!selectedServiceId) {
      toast({
        title: 'Error',
        description: 'Please select a service',
        variant: 'destructive',
      });
      return;
    }

    setLoading(true);
    try {
      const travelConfirmation = await travel.confirmSave();
      if (!travelConfirmation) return;
      const token = localStorage.getItem('authToken') || localStorage.getItem('token');
      const result = await submitShootServiceMutation({ url: `${API_BASE_URL}/api/shoots/${shoot.id}`, token,
        payload: { ...buildServicePayload(), ...travelConfirmation } });

      if (result.kind === 'confirmation_required') {
        throw new Error('The shoot changed while this dialog was open. Refresh it before adding a service.');
      }

      toast({
        title: 'Success',
        description: 'Service added successfully',
      });
      
      setOpen(false);
      setSelectedServiceId('');
      setQuantity(1);
      setCustomPrice('');
      setPhotographerPay('');
      setScheduleDate('');
      setScheduleTime('10:00');
      onShootUpdate();
    } catch (error: unknown) {
      if (error instanceof ShootServiceMutationError) travel.acceptServerError(error.data);
      console.error('Error adding service:', error);
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to add service',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  // Filter out services already attached to shoot
  const getExistingServiceEntries = () => getCatalogServiceEntries(scopedShoot);

  const resolveExistingServiceId = (entry: unknown): string | null => {
    if (entry && typeof entry === 'object') {
      const record = entry as Record<string, unknown>;
      const rawId = record.service_id ?? record.serviceId ?? record.id;
      return rawId === null || rawId === undefined ? null : String(rawId);
    }

    const name = String(entry || '').trim().toLowerCase();
    if (!name) return null;
    const matchedService = services.find((service) => service.name.trim().toLowerCase() === name);
    return matchedService ? String(matchedService.id) : null;
  };

  const currentServiceIds = getExistingServiceEntries()
    .map(resolveExistingServiceId)
    .filter((id): id is string => Boolean(id));
  const availableServices = services.filter(s => !currentServiceIds.includes(String(s.id)));

  const buildScheduledAtIso = (dateValue?: string, timeValue?: string): string | null => {
    if (unitScope.isMultiUnit) return buildShootScheduleTimestamp(dateValue, timeValue || '10:00', shoot.timezone);
    return buildWallClockIso(dateValue, timeValue || '10:00');
  };

  const travel = useTravelFeasibility({ payload: open && selectedServiceId ? safelyBuildTravelPayload(() => shootTravelPayload(shoot, buildServicePayload(), 'update')) : null });
  return (
    <>
      <Button 
        variant="outline" 
        size="sm" 
        className="text-xs"
        onClick={() => setOpen(true)}
      >
        <Plus className="h-3 w-3 mr-1" />
        Add Service
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Service to Shoot</DialogTitle>
            <DialogDescription>
              Select a service to add to this shoot
            </DialogDescription>
          </DialogHeader>

          <ShootUnitScopeBar shoot={shoot} disabled={loading || Boolean(selectedServiceId)} />
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="service">Service</Label>
              <ServicePickerField id="service" label="Choose a service to add" value={selectedServiceId}
                onValueChange={value => { setSelectedServiceId(value); setQuantity(1); }}
                options={availableServices.map(service => ({ ...service, id: String(service.id) }))}
                effectiveSqft={effectiveSqft} />
            </div>

            {selectedService?.allow_multiple && (
              <div className="flex items-center justify-between gap-3">
                <Label>Quantity</Label>
                <div className="flex items-center gap-3">
                  <Button type="button" variant="outline" size="icon" aria-label="Decrease service quantity" disabled={quantity <= 1} onClick={() => setQuantity(current => Math.max(1, current - 1))}><Minus className="h-4 w-4" /></Button>
                  <span aria-live="polite" className="min-w-6 text-center tabular-nums">{quantity}</span>
                  <Button type="button" variant="outline" size="icon" aria-label="Increase service quantity" onClick={() => setQuantity(current => current + 1)}><Plus className="h-4 w-4" /></Button>
                </div>
              </div>
            )}

            {needsArea && <p className="text-sm text-muted-foreground">Enter the square footage in the property details before adding this service.</p>}
            {!areaPriced && <div className="space-y-2">
              <Label htmlFor="price">Custom Price per item (Optional)</Label>
              <Input
                id="price"
                type="number"
                step="0.01"
                placeholder="Leave empty to use service default price"
                value={customPrice}
                onChange={(e) => setCustomPrice(e.target.value)}
              />
            </div>}
            <div className="space-y-2">
              <Label htmlFor="photographerPay">Photographer's Pay per item (Optional)</Label>
              <Input
                id="photographerPay"
                type="number"
                step="0.01"
                placeholder="Amount photographer will charge for this service"
                value={photographerPay}
                onChange={(e) => setPhotographerPay(e.target.value)}
              />
            </div>
            {isFinancialOnlyService(services.find(service => String(service.id) === selectedServiceId)) ? (
              <p className="text-sm text-muted-foreground">No visit required for this fee.</p>
            ) : <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="serviceScheduleDate">Schedule Date</Label>
                <Input
                  id="serviceScheduleDate"
                  type="date"
                  value={scheduleDate}
                  onChange={(e) => setScheduleDate(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="serviceScheduleTime">Schedule Time</Label>
                <Select value={scheduleTime} onValueChange={setScheduleTime}>
                  <SelectTrigger id="serviceScheduleTime">
                    <SelectValue placeholder="Select time" />
                  </SelectTrigger>
                  <SelectContent>
                    {timeOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>}
          </div>

          <TravelFeasibilityPanel travel={travel} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleAddService} disabled={loading || !selectedServiceId || needsArea || travel.blocked}>
              {loading ? 'Adding...' : 'Add Service'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
