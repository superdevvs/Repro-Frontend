import { useId } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { CatalogPricing } from './catalogPricing';

export function ServicePricingFields({ service, onChange }: {
  service: CatalogPricing;
  onChange: (patch: Partial<CatalogPricing>) => void;
}) {
  const id = useId();
  const mode = service.area_unit ?? service.pricing_type ?? 'fixed';
  const unit = service.area_unit === 'sqm' ? 'm²' : 'ft²';

  return <>
    <div className="space-y-2">
      <Label htmlFor={`${id}-mode`}>Pricing</Label>
      <Select value={mode} onValueChange={(value: 'fixed' | 'variable' | 'sqft' | 'sqm') => {
        const areaUnit = value === 'sqft' || value === 'sqm' ? value : null;
        onChange({ pricing_type: value === 'variable' ? 'variable' : 'fixed', area_unit: areaUnit });
      }}>
        <SelectTrigger id={`${id}-mode`}><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="fixed">Fixed Price</SelectItem>
          <SelectItem value="variable">Variable (SQFT)</SelectItem>
          <SelectItem value="sqft">Per square foot (ft²)</SelectItem>
          <SelectItem value="sqm">Per square meter (m²)</SelectItem>
        </SelectContent>
      </Select>
    </div>
    {mode !== 'variable' && (
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          {service.area_unit ? <>
            <Label htmlFor={`${id}-rate`}>Rate ($/{unit})</Label>
            <Input id={`${id}-rate`} name="area_rate" type="number" min="0.0001" max="99999999.9999" step="0.0001"
              value={service.area_rate ?? ''} placeholder="0.65"
              onChange={event => onChange({ area_rate: event.target.value })} />
          </> : <>
            <Label htmlFor={`${id}-price`}>Price ($)</Label>
            <Input id={`${id}-price`} name="price" type="number" step="0.01"
              value={service.price} placeholder="0.00"
              onChange={event => onChange({ price: event.target.value })} />
          </>}
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${id}-delivery`}>Delivery Time (hours)</Label>
          <Input id={`${id}-delivery`} name="delivery_time" type="number"
            value={service.delivery_time ?? ''} placeholder="24"
            onChange={event => onChange({ delivery_time: event.target.value })} />
        </div>
      </div>
    )}
  </>;
}
