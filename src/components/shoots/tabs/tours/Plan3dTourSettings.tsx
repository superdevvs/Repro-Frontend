import { Plan3dStatusPanel } from '@/components/floorplans/Plan3dStatusPanel';
import { Switch } from '@/components/ui/switch';
import { plan3dVisibilityKeys, type PublicTourVisibilityControl } from './usePublicTourVisibility';

export function Plan3dTourSettings({ shootId, visibility, showStatus }: {
  shootId: string | number; visibility: PublicTourVisibilityControl; showStatus: boolean;
}) {
  if (!visibility.canManage) return null;

  return <div role="group" aria-label="3D Plan settings" aria-busy={visibility.saving} className="space-y-2 border-t bg-muted/10 p-3">
    <div>
      <p className="text-xs font-semibold">3D Plan</p>
      <p className="mt-0.5 text-[11px] text-muted-foreground">Show the interactive floor plan when it’s ready.</p>
    </div>
    <div className="grid gap-2 sm:grid-cols-2">
      {(['branded', 'mls'] as const).map((audience) => {
        const label = audience === 'branded' ? 'Show on Branded tour' : 'Show on MLS tours';
        const key = plan3dVisibilityKeys[audience];
        return <label key={key} className="flex min-h-10 items-center justify-between gap-3 rounded-md border bg-background/60 px-3 text-xs">
          {label}
          <Switch
            checked={visibility.visibility[key]}
            disabled={visibility.saving}
            onCheckedChange={(enabled) => void visibility.save(key, enabled)}
          />
        </label>;
      })}
    </div>
    {showStatus && <Plan3dStatusPanel shootId={shootId} className="border-t pt-2" showTitle={false} />}
  </div>;
}
