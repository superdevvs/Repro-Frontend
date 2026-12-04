import { useRef, useState } from 'react';
import { useToast } from '@/hooks/use-toast';

export function useShootDownloadAction(isDownloading = false) {
  const { toast } = useToast();
  const [activeDownload, setActiveDownload] = useState<string | null>(null);
  const activeDownloadRef = useRef(false);
  const downloadBusy = isDownloading || activeDownload !== null;

  const runDownload = async (key: string, action: () => void | Promise<void>) => {
    if (isDownloading || activeDownloadRef.current) return;
    activeDownloadRef.current = true;
    setActiveDownload(key);
    try {
      await action();
    } catch (error) {
      toast({ title: 'Download failed', description: error instanceof Error ? error.message : 'Please try again.', variant: 'destructive' });
    } finally {
      activeDownloadRef.current = false;
      setActiveDownload(null);
    }
  };

  return { activeDownload, downloadBusy, runDownload };
}
