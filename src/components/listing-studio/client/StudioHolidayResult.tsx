import { VideoBetaNotice, VideoBetaPill } from '@/features/studio-video/VideoBeta';
import { holidaySettings, holidaySummary } from '@/lib/studioHoliday';
import { listingStudioClient } from '@/services/listingStudioClientService';
import type { StudioOrder } from '@/types/listingStudioClient';
import { SantaVideo } from './SantaVideo';

export function StudioHolidayResult({ order, readOnly }: { order: StudioOrder; readOnly?: boolean }) {
  const { options, videoStatus } = order.item;
  if (order.service !== 'holiday' || (!options && !videoStatus)) return null;
  return <div className="studio-holiday-result space-y-3 rounded-xl border p-3">
    {order.actions.canCheckout && (options?.video || options?.santa) && <><VideoBetaPill /><VideoBetaNotice source="holiday" /></>}
    {options && <p className="text-xs leading-5">{holidaySummary(holidaySettings(options))}</p>}
    <SantaVideo status={videoStatus} sourceId={order.id} load={signal => listingStudioClient.video(order.id, signal)}
      readOnly={readOnly || !order.actions.canDownload} />
  </div>;
}
