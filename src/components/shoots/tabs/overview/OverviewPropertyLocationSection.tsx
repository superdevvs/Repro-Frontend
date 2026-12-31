import type { Dispatch, ReactNode, SetStateAction } from 'react';
import { BedDouble, ChevronDown, MapPinIcon, Ruler, ShowerHead } from 'lucide-react';
import AddressLookupField from '@/components/AddressLookupField';
import { Input } from '@/components/ui/input';
import { ShootData } from '@/types/shoots';
import type { AddressDetailsForLookup } from './shootOverviewEditorSupport';
import { getOverviewPropertyType, overviewPropertyTypes } from './overviewPropertyType';
import './OverviewPropertyLocationSection.css';

type PropertyMetricsEdit = {
  beds: string;
  baths: string;
  sqft: string;
};

type PropertyMetric = {
  label: string;
  icon: typeof BedDouble;
  value: string;
};

type OverviewPropertyLocationSectionProps = {
  isEditMode: boolean;
  propertyMetrics: PropertyMetric[];
  propertyMetricsEdit: PropertyMetricsEdit;
  setPropertyMetricsEdit: Dispatch<SetStateAction<PropertyMetricsEdit>>;
  propertyYearBuiltEdit: string;
  setPropertyYearBuiltEdit: (value: string) => void;
  propertyTypeEdit: string;
  setPropertyTypeEdit: (value: string) => void;
  addressInput: string;
  setAddressInput: (value: string) => void;
  editedShoot: Partial<ShootData>;
  shoot: ShootData;
  updateField: (field: string, value: unknown) => void;
  clearAddressDerivedState: (options?: { keepAddressInput?: boolean }) => void;
  handleAddressSelect: (details: AddressDetailsForLookup) => void;
  getLocationAddress: () => string;
  locationDetails: {
    city?: string;
    state?: string;
    zip?: string;
  };
  hasWeatherDetails: boolean;
  formattedTemperature: string | null;
  weatherDescription: string | null;
  weatherIcon: ReactNode;
  /** Read-only adopted shoot schedule (services SoT) shown under weather. */
  adoptedScheduleDisplay?: string | null;
  /** Access summary beside the metrics; editable access form in edit mode. */
  rightSlot?: ReactNode;
  /** Optional full-width instructions below the summary row. */
  bottomSlot?: ReactNode;
  unitSelector?: ReactNode;
};

const propertyMetricFields: Array<{
  key: keyof PropertyMetricsEdit;
  label: string;
  icon: typeof BedDouble;
  placeholder: string;
}> = [
  { key: 'beds', label: 'Beds', icon: BedDouble, placeholder: '0' },
  { key: 'baths', label: 'Baths', icon: ShowerHead, placeholder: '0' },
  { key: 'sqft', label: 'Sqft', icon: Ruler, placeholder: '0' },
];

export function OverviewPropertyLocationSection({
  isEditMode,
  propertyMetrics,
  propertyMetricsEdit,
  setPropertyMetricsEdit,
  propertyYearBuiltEdit,
  setPropertyYearBuiltEdit,
  propertyTypeEdit,
  setPropertyTypeEdit,
  addressInput,
  setAddressInput,
  editedShoot,
  shoot,
  updateField,
  clearAddressDerivedState,
  handleAddressSelect,
  getLocationAddress,
  locationDetails,
  hasWeatherDetails,
  formattedTemperature,
  weatherDescription,
  weatherIcon,
  adoptedScheduleDisplay = null,
  rightSlot,
  bottomSlot,
  unitSelector,
}: OverviewPropertyLocationSectionProps) {
  const savedType = getOverviewPropertyType(shoot.propertyDetails ?? shoot.property_details ?? {});
  const initialType = editedShoot.propertyDetails ? getOverviewPropertyType(editedShoot.propertyDetails) : savedType;
  const propertyMetricsGridClassName = propertyMetrics.length > 3
    ? 'grid grid-cols-2 gap-2 sm:grid-cols-4'
    : 'grid grid-cols-3 gap-2';

  const propertyDetailsCard = (
    <div aria-label="Property details" className={`shoot-property-metrics min-w-0 p-2.5 h-full ${isEditMode || !rightSlot ? 'border rounded-lg bg-card' : ''}`}>
      <div className={!isEditMode && rightSlot ? 'sr-only' : 'text-[11px] font-semibold text-muted-foreground uppercase mb-1.5'}>
        Property details
      </div>
        {isEditMode ? (
          <div className="flex flex-col gap-2">
            {propertyMetricFields.map(({ key, label, placeholder }) => (
              <div key={key} className="flex items-center gap-3">
                <span className="w-14 shrink-0 text-[11px] uppercase text-muted-foreground font-semibold">{label}</span>
                <Input
                  type="text"
                  inputMode="decimal"
                  value={propertyMetricsEdit[key]}
                  onChange={(event) =>
                    setPropertyMetricsEdit((previous) => ({
                      ...previous,
                      [key]: event.target.value,
                    }))
                  }
                  placeholder={placeholder}
                  className="h-8 w-24 text-xs"
                />
              </div>
            ))}
            <div className="flex items-center gap-3">
              <label htmlFor="overview-year-built" className="w-14 shrink-0 text-[11px] uppercase text-muted-foreground font-semibold">Year built</label>
              <Input
                id="overview-year-built"
                type="text"
                inputMode="numeric"
                value={propertyYearBuiltEdit}
                onChange={(event) => setPropertyYearBuiltEdit(event.target.value)}
                placeholder="Unknown"
                className="h-8 w-24 text-xs"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1">
              <label htmlFor="overview-property-type" className="text-[11px] uppercase text-muted-foreground font-semibold">Property type</label>
              <div className="relative min-w-0">
                <select
                  id="overview-property-type"
                  value={propertyTypeEdit}
                  onChange={(event) => setPropertyTypeEdit(event.target.value)}
                  className="h-8 w-full min-w-0 cursor-pointer appearance-none rounded-md border border-input bg-background pl-2 pr-8 text-xs"
                >
                  {!initialType && <option value="">Not set</option>}
                  {[...new Set([...overviewPropertyTypes, initialType, propertyTypeEdit])].filter(Boolean).map(value => (
                    <option key={value} value={value}>{value}</option>
                  ))}
                </select>
                <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              </div>
            </div>
          </div>
        ) : (
          <div className={propertyMetricsGridClassName}>
            {propertyMetrics.map(({ label, icon: Icon, value }) => (
              <div key={label} className="flex min-w-0 items-center gap-2">
                <div className="shoot-property-metric-icon hidden h-7 w-7 shrink-0 rounded-full bg-muted items-center justify-center sm:flex">
                  <Icon className="h-3.5 w-3.5 text-muted-foreground" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] uppercase text-muted-foreground font-semibold">{label}</div>
                  <div className="break-words text-xs font-medium">{value}</div>
                </div>
              </div>
            ))}
            {savedType && (
              <div className="col-span-full flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 border-t pt-2">
                <span className="text-[11px] uppercase text-muted-foreground font-semibold">Property type</span>
                <span className="min-w-0 break-words text-xs font-medium">{savedType}</span>
              </div>
            )}
          </div>
        )}
      </div>
  );

  const locationCard = (
      <div className="min-w-0 p-2.5 border rounded-lg bg-card" aria-label="Property location">
        <div className="flex items-center justify-between gap-3 mb-1.5">
          <div className="flex items-center gap-1.5">
            <MapPinIcon className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-[11px] font-semibold text-muted-foreground uppercase">Location</span>
          </div>
          <div className="shrink-0 flex items-center gap-1.5">
            {weatherIcon}
            {hasWeatherDetails ? (
              <div className="flex items-center gap-1.5">
                {formattedTemperature && <span className="text-xs font-medium">{formattedTemperature}</span>}
                {weatherDescription && (
                  <span className="text-xs text-muted-foreground capitalize">{weatherDescription}</span>
                )}
              </div>
            ) : (
              <span className="text-xs text-muted-foreground">No data</span>
            )}
          </div>
        </div>
            {isEditMode ? (
              <div className="space-y-1.5 text-xs">
                <div className="flex flex-col gap-1">
                  <span className="text-muted-foreground">Address:</span>
                  <AddressLookupField
                    value={addressInput}
                    onChange={(value) => {
                      setAddressInput(value);
                      updateField('location.address', value);
                    }}
                    onSelectionReset={() => {
                      clearAddressDerivedState();
                    }}
                    onSelectionStarted={() => {
                      clearAddressDerivedState({ keepAddressInput: false });
                    }}
                    onAddressSelect={handleAddressSelect}
                    className="text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="flex flex-col gap-1">
                    <span className="text-muted-foreground">City:</span>
                    <Input
                      type="text"
                      value={editedShoot.location?.city || shoot.location?.city || ''}
                      onChange={(event) => updateField('location.city', event.target.value)}
                      className="h-7 text-xs"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-muted-foreground">State:</span>
                    <Input
                      type="text"
                      maxLength={2}
                      value={editedShoot.location?.state || shoot.location?.state || ''}
                      onChange={(event) => updateField('location.state', event.target.value.toUpperCase())}
                      className="h-7 text-xs"
                    />
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-muted-foreground">ZIP:</span>
                  <Input
                    type="text"
                    value={editedShoot.location?.zip || shoot.location?.zip || ''}
                    onChange={(event) => updateField('location.zip', event.target.value)}
                    className="h-7 text-xs"
                  />
                </div>
              </div>
            ) : (
              <div className="text-xs">
                <div className="select-text cursor-text font-medium break-words" data-testid="overview-location-address">{getLocationAddress()}</div>
                <div className="mt-0.5 flex items-baseline justify-between gap-3">
                  <div className="select-text cursor-text text-muted-foreground min-w-0 break-words" data-testid="overview-location-locality">
                    {[locationDetails.city, locationDetails.state, locationDetails.zip].filter(Boolean).join(', ') || 'Not set'}
                  </div>
                  {adoptedScheduleDisplay ? (
                    <div
                      className="shrink-0 text-[11px] text-muted-foreground text-right leading-tight"
                      data-testid="overview-location-schedule"
                    >
                      {adoptedScheduleDisplay}
                    </div>
                  ) : null}
                </div>
              </div>
            )}
        {unitSelector}
      </div>
  );

  return (
    <>
      {rightSlot ? (
        isEditMode ? (
          <div className="grid grid-cols-1 md:grid-cols-5 gap-2 items-stretch">
            <div className="md:col-span-3 min-w-0">{propertyDetailsCard}</div>
            <div className="md:col-span-2 min-w-0">{rightSlot}</div>
          </div>
        ) : (
          <div className="overflow-hidden rounded-lg border bg-card" aria-label="Property details and access">
            <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] items-stretch">
              {propertyDetailsCard}
              <div className="min-w-0 border-l">{rightSlot}</div>
            </div>
            {bottomSlot}
          </div>
        )
      ) : (
        propertyDetailsCard
      )}
      {locationCard}
    </>
  );
}
