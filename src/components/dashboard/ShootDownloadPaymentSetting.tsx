import { useEffect, useId, useState } from 'react';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useShootMutationRefresh } from '@/hooks/useShootMutationRefresh';
import { apiClient } from '@/services/api';
import { normalizeApiError } from '@/services/apiError';
import type { ShootData } from '@/types/shoots';

type DownloadPaymentPolicy = {
  require_full_payment_before_downloads: boolean;
  full_payment_downloads_locked: boolean;
};

export function ShootDownloadPaymentSetting({ shoot, onUpdate }: {
  shoot: ShootData;
  onUpdate?: (updated: DownloadPaymentPolicy) => void;
}) {
  const id = useId();
  const [required, setRequired] = useState(shoot.require_full_payment_before_downloads === true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const refresh = useShootMutationRefresh();

  useEffect(() => setRequired(shoot.require_full_payment_before_downloads === true), [shoot.require_full_payment_before_downloads]);

  const save = async (next: boolean) => {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      const response = await apiClient.patch<{ data: DownloadPaymentPolicy }>(
        `/shoots/${shoot.id}/download-payment-policy`,
        { require_full_payment_before_downloads: next },
        { timeout: 30_000 },
      );
      const policy = response.data.data;
      setRequired(policy.require_full_payment_before_downloads);
      onUpdate?.(policy);
    } catch (cause) {
      setError(normalizeApiError(cause).message);
    } finally {
      setPending(false);
      refresh(shoot.id);
    }
  };

  return <section className="rounded-lg border p-3.5" aria-busy={pending}>
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <Label htmlFor={id}>Require full payment before downloads</Label>
        <p id={`${id}-help`} className="mt-1 text-xs text-muted-foreground">
          Unlock client downloads and guest download links when the full order balance is paid.
        </p>
      </div>
      <Switch id={id} aria-describedby={`${id}-help`} checked={required} disabled={pending} onCheckedChange={value => void save(value)} />
    </div>
    {pending && <p role="status" className="mt-2 text-xs text-muted-foreground">Saving…</p>}
    {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
  </section>;
}
