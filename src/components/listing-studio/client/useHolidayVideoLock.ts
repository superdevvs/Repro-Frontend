import { useVideoBeta } from '@/features/studio-video/VideoBeta';
import type { HolidayOptions } from '@/lib/studioHoliday';

// A deep link, a saved variation or a batch can still carry a video request.
// Require an explicit switch to Photo before charging for a different output.
export function useHolidayVideoLock(tool: string | undefined, options: HolidayOptions) {
  const { locked } = useVideoBeta();
  return locked && tool === 'holiday' && Boolean(options.video || options.santa);
}
