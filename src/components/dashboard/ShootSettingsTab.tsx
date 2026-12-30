import React, { useEffect, useState } from "react";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { InvoiceData } from '@/utils/invoiceUtils';
import { useAuth } from "@/components/auth";
import { MultiSelectChecklist } from "@/components/ui/multi-select-checklist";

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { toast as sonnerToast } from "@/lib/sonner-toast";
import { DollarSignIcon as DSIcon } from "lucide-react";
import { ShootData, ShootGhostUser } from "@/types/shoots";
import { format } from "date-fns";
import { Switch } from "@/components/ui/switch";
import { DollarSignIcon, ExternalLink, X } from "lucide-react";
import { API_BASE_URL } from '@/config/env';

import { PaymentDialog, type InvoicePaymentCompletePayload } from "@/components/invoices/PaymentDialog";
import { ShootAutoEditSettings } from '@/components/dashboard/ShootAutoEditSettings';
import { ShootAutoDeliverySettings } from '@/components/dashboard/ShootAutoDeliverySettings';
import { ShootDownloadPaymentSetting } from '@/components/dashboard/ShootDownloadPaymentSetting';
import { finalizeShootWithProgressToast } from "@/components/shoots/finalize/finalizeShootWithProgressToast";
import { useShootFiles, type MediaFile } from '@/hooks/useShootFiles';
import { getShootFilesCacheKey } from '@/utils/shootFilesCacheKey';
import { formatPaymentMethod } from '@/utils/paymentUtils';
import { getImageUrl, normalizeImageUrl } from '@/utils/imageUrl';
import { featuredShootDescription, featuredShootNotice, normalizeFeaturedHomepageImages, resolveFeaturedHomepageState, saveFeaturedShoot, withHomepageCover } from './featuredHomepage';

interface ShootSettingsTabProps {
  shoot: ShootData;
  isAdmin?: boolean;
  isClient?: boolean;
  canManageGhostUsers?: boolean;
  onUpdate?: (updated: ShootSettingsUpdate) => void; // optimistic update callback
  onDelete?: () => void;
  onProcessPayment?: (invoice: InvoiceData) => void;
  currentInvoice?: InvoiceData | null;
}

type DownloadableMode = "automatic" | "unlocked" | "locked";

type GhostClientOption = {
  id: string;
  name: string;
  email?: string;
  company?: string;
};

type ShootSettingsMeta = Record<string, boolean | string | number | null | undefined> & {
  finalized?: boolean;
  downloadable?: boolean;
  downloadable_mode?: DownloadableMode;
  downloadableMode?: DownloadableMode;
};

type ShootSettingsExtension = {
  meta?: ShootSettingsMeta;
  downloadable?: boolean;
  downloadable_mode?: DownloadableMode;
  downloadableMode?: DownloadableMode;
  auto_edit_enabled?: boolean;
  auto_edit_preferences?: {
    editing_type?: string;
    style?: string;
  };
  vs_naming?: string;
  custom_filename?: string;
  hide_proof?: boolean;
  is_private_listing?: boolean;
  workflow_status?: string;
};

type ShootSettingsData = ShootData & ShootSettingsExtension;
type ShootSettingsUpdate = Partial<ShootData> & ShootSettingsExtension;

type DashboardImageFile = (NonNullable<ShootData['files']>[number] | MediaFile) & {
  file_type?: string;
  workflow_stage?: string;
  isCover?: boolean;
  mime_type?: string;
  is_client_hidden?: boolean;
  isClientHidden?: boolean;
  is_extra?: boolean;
  isExtra?: boolean;
};

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' ? value as Record<string, unknown> : {};

const asShootSettingsData = (shoot: ShootData): ShootSettingsData =>
  shoot as ShootSettingsData;

const resolveServiceName = (value: unknown): string => {
  if (typeof value === 'string') return value;
  const service = asRecord(value);
  return String(service.name ?? service.label ?? '');
};

const PUBLIC_SITE_URL = import.meta.env.VITE_PUBLIC_SITE_URL?.trim() || 'https://reprophotos.com';

const resolveDownloadableMode = (shoot: ShootData): DownloadableMode => {
  const source = asShootSettingsData(shoot);
  const meta = source.meta;
  const candidates = [
    meta?.downloadable_mode,
    meta?.downloadableMode,
    source.downloadable_mode,
    source.downloadableMode,
    meta?.downloadable,
    source.downloadable,
  ];

  for (const candidate of candidates) {
    if (candidate === "automatic" || candidate === "unlocked" || candidate === "locked") {
      return candidate;
    }
    if (candidate === true) {
      return "unlocked";
    }
    if (candidate === false) {
      return "locked";
    }
  }

  return "automatic";
};

const resolveMlsImageWidth = (shoot: ShootData): string => {
  const value = shoot.mls_image_width ?? shoot.mlsImageWidth ?? '';
  return value === null || value === undefined ? '' : String(value);
};

const resolveFeaturedField = (shoot: ShootData, snake: string, camel: string): string => {
  const source = asRecord(shoot);
  const value = source[snake] ?? source[camel] ?? '';
  return value === null || value === undefined ? '' : String(value);
};

const isDashboardImageFile = (file: DashboardImageFile): boolean => {
  const mime = String(file?.mime_type || file?.file_type || file?.fileType || '').toLowerCase();
  if (mime.includes('/') && mime !== 'application/octet-stream') return mime.startsWith('image/');
  const filename = String(file?.filename || file?.stored_filename || file?.path || file?.url || '').toLowerCase();
  return /\.(jpe?g|png|webp)$/i.test(filename);
};

const isEditedDashboardImageFile = (file: DashboardImageFile): boolean => {
  const stage = String(file?.workflow_stage || file?.workflowStage || '').toLowerCase();
  return ['completed', 'verified'].includes(stage) && isDashboardImageFile(file)
    && !file.is_extra && !file.isExtra && !['raw', 'extra', 'floorplan'].includes(String(file.media_type ?? '').toLowerCase());
};

const hasDownloadableModeValue = (shootLike: unknown): boolean => {
  if (!shootLike || typeof shootLike !== "object") {
    return false;
  }

  const source = asRecord(shootLike);
  const meta = asRecord(source.meta);
  const candidates = [
    meta?.downloadable_mode,
    meta?.downloadableMode,
    source?.downloadable_mode,
    source?.downloadableMode,
    meta?.downloadable,
    source?.downloadable,
  ];

  return candidates.some((candidate) => candidate !== undefined && candidate !== null);
};

const normalizeGhostUsers = (shoot: ShootData): ShootGhostUser[] => {
  return Array.isArray(shoot.ghostUsers)
    ? shoot.ghostUsers.filter((ghostUser): ghostUser is ShootGhostUser => Boolean(ghostUser?.id))
    : [];
};

const normalizeGhostUserIds = (shoot: ShootData): string[] => {
  if (Array.isArray(shoot.ghostUserIds) && shoot.ghostUserIds.length > 0) {
    return shoot.ghostUserIds.map((id) => String(id));
  }

  return normalizeGhostUsers(shoot).map((ghostUser) => String(ghostUser.id));
};

export function ShootSettingsTab({
  shoot,
  isAdmin = false,
  isClient = false,
  canManageGhostUsers = false,
  onUpdate,
  onDelete,
  onProcessPayment,
  currentInvoice = null,
}: ShootSettingsTabProps) {
  const settingsShoot = asShootSettingsData(shoot);
  // ---------- local state ----------
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  // toggles (use shoot meta if available; safe cast to avoid TS errors)
  const [isFinalized, setIsFinalized] = useState<boolean>(() => Boolean(settingsShoot.meta?.finalized));
  const [downloadableMode, setDownloadableMode] = useState<DownloadableMode>(() => resolveDownloadableMode(shoot));
  const [isMarkedPaid, setIsMarkedPaid] = useState<boolean>(() => !!settingsShoot?.payment?.totalPaid);
  const [isPrivateExclusive, setIsPrivateExclusive] = useState<boolean>(() => !!(settingsShoot?.is_private_listing || settingsShoot?.isPrivateListing));
  const [featuredState, setFeaturedState] = useState(() => resolveFeaturedHomepageState(shoot));
  const [isSavingFeaturedHero, setIsSavingFeaturedHero] = useState(false);
  const [timezone, setTimezone] = useState<string>(() => settingsShoot?.timezone || 'America/New_York');
  const [mlsImageWidth, setMlsImageWidth] = useState<string>(() => resolveMlsImageWidth(shoot));

  const auth = useAuth();
  const role = auth?.user?.role || 'client';
  const isSalesRep = role === 'salesRep';
  const isEditingManager = role === 'editing_manager';

  const [savingToggleKey, setSavingToggleKey] = useState<string | null>(null); // to show loading state per toggle

  // Payment dialog state
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [processingPayment, setProcessingPayment] = useState(false); // kept if needed elsewhere

  // Local invoice state (sync with prop if provided)
  const [localInvoice, setLocalInvoice] = useState<InvoiceData | null>(currentInvoice ?? null);
  const [ghostClientOptions, setGhostClientOptions] = useState<GhostClientOption[]>([]);
  const [selectedGhostUserIds, setSelectedGhostUserIds] = useState<string[]>(() => normalizeGhostUserIds(shoot));
  const [ghostUserPickerOpen, setGhostUserPickerOpen] = useState(false);

  // initialize from prop
  useEffect(() => {
    const currentSettings = asShootSettingsData(shoot);
    // refresh toggles from fresh shoot prop
    setIsFinalized(Boolean(currentSettings.meta?.finalized));
    setDownloadableMode(resolveDownloadableMode(shoot));
    setIsMarkedPaid(Boolean(currentSettings.payment?.totalPaid));
    setIsPrivateExclusive(Boolean(currentSettings.is_private_listing || currentSettings.isPrivateListing));
    setFeaturedState(resolveFeaturedHomepageState(shoot));
    setTimezone(currentSettings.timezone || 'America/New_York');
    setMlsImageWidth(resolveMlsImageWidth(shoot));
    setSelectedGhostUserIds(normalizeGhostUserIds(shoot));
  }, [shoot]);

  const canManagePrivateExclusive = isAdmin || isClient || isSalesRep;
  const canManageFeaturedShoot = isAdmin || isSalesRep || isEditingManager;
  const canApproveFeaturedShoot = ['admin', 'superadmin', 'super_admin'].includes(String(role).trim().toLowerCase());
  const canManageGhostUsersResolved = canManageGhostUsers || isAdmin || isSalesRep;

  const normalizedStatus = String(settingsShoot?.workflowStatus || settingsShoot?.workflow_status || settingsShoot?.status || '').toLowerCase();
  const eligibleForPrivateExclusive = ['delivered', 'ready_for_client', 'admin_verified', 'ready', 'completed'].includes(normalizedStatus);

  // keep localInvoice in sync with prop changes
  useEffect(() => {
    setLocalInvoice(currentInvoice ?? null);
  }, [currentInvoice]);

  useEffect(() => {
    if (!canManageGhostUsersResolved) return;

    let active = true;

    const fetchClients = async () => {
      try {
        const token = localStorage.getItem('authToken') || localStorage.getItem('token');
        const response = await fetch(`${API_BASE_URL}/api/admin/clients`, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json',
          },
        });
        if (!response.ok) return;

        const json: unknown = await response.json();
        const responseRecord = asRecord(json);
        const clientValues = Array.isArray(responseRecord.data)
          ? responseRecord.data
          : Array.isArray(responseRecord.users)
            ? responseRecord.users
            : Array.isArray(json)
              ? json
              : [];
        const clients = clientValues
          .map(asRecord)
          .filter((client) => client.id !== undefined && client.id !== null)
          .map((client) => ({
            id: String(client.id),
            name: String(client.name || 'Client'),
            email: String(client.email || ''),
            company: String(client.company_name || client.company || ''),
          }));
        const existingGhostUsers = normalizeGhostUsers(shoot).map((ghostUser) => ({
          id: String(ghostUser.id),
          name: ghostUser.name,
          email: ghostUser.email || '',
          company: ghostUser.company || '',
        }));

        const combined = Array.from(
          new Map([...existingGhostUsers, ...clients].map((client) => [client.id, client])).values(),
        );

        if (active) {
          setGhostClientOptions(combined);
        }
      } catch (error) {
        console.error('Error fetching ghost clients:', error);
      }
    };

    void fetchClients();

    return () => {
      active = false;
    };
  }, [canManageGhostUsersResolved, shoot]);

  // ---------- helpers ----------
  const formatMoney = (v: number) => `$${v.toFixed(2)}`;
  const computedTaxAmount = () => (settingsShoot?.payment?.baseQuote ?? 0) * (settingsShoot?.payment?.taxRate ?? 0) / 100;
  const computedTotalQuote = () => settingsShoot?.payment?.baseQuote ?? 0 + computedTaxAmount();

  // ---------- generic toggle persistence ----------
  const toggleSetting = async (key: string, value: boolean | string | number | null) => {
    setSavingToggleKey(key);
    try {
      const base = API_BASE_URL;
      const token = (typeof window !== 'undefined') ? (localStorage.getItem('authToken') || localStorage.getItem('token')) : null;

      if (key === 'finalized') {
        if (value === true) {
          // Finalize through the shared runner: it owns the progress toast for
          // the queued background work and every outcome message.
          const outcome = await finalizeShootWithProgressToast({
            shootId: shoot.id,
            shootLabel: settingsShoot.location?.address,
            body: { final_status: 'admin_verified' },
          });
          // The runner already reported the failure; don't double-toast it.
          if (outcome.status === 'error' || outcome.status === 'failed') {
            return;
          }
          // Optimistic update
          onUpdate?.({ meta: { ...(settingsShoot.meta || {}), finalized: true } });
        } else {
          // Disabling finalized toggle does not undo backend finalization
          sonnerToast.success('Finalization disabled (UI only)');
          onUpdate?.({ meta: { ...(settingsShoot.meta || {}), finalized: false } });
        }
      } else {
        // Update shoot settings via PATCH endpoint
        const res = await fetch(`${base}/api/shoots/${shoot.id}`, {
          method: 'PATCH',
          headers: {
            'Accept': 'application/json',
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ [key]: value })
        });
        if (!res.ok) {
          const errorJson = await res.json().catch(() => null);
          const message =
            errorJson?.message
            || errorJson?.error
            || (errorJson?.errors ? Object.values(errorJson.errors).flat().join(' ') : null)
            || `Server ${res.status}`;
          throw new Error(message);
        }

        const successJson = await res.json().catch(() => null);
        const returned = successJson?.data || successJson;
        if (key === 'is_private_listing') {
          const persisted =
            returned?.is_private_listing !== undefined
              ? Boolean(returned.is_private_listing)
              : (returned?.isPrivateListing !== undefined ? Boolean(returned.isPrivateListing) : Boolean(value));
          setIsPrivateExclusive(persisted);
          onUpdate?.({ isPrivateListing: persisted });

          // Verify persistence by re-fetching the shoot
          try {
            const verifyRes = await fetch(`${base}/api/shoots/${shoot.id}`, {
              headers: {
                'Accept': 'application/json',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
              },
            });

            if (verifyRes.ok) {
              const verifyJson = await verifyRes.json().catch(() => null);
              const verifyData = verifyJson?.data || verifyJson;
              const verified =
                verifyData?.is_private_listing !== undefined
                  ? Boolean(verifyData.is_private_listing)
                  : (verifyData?.isPrivateListing !== undefined ? Boolean(verifyData.isPrivateListing) : persisted);

              setIsPrivateExclusive(verified);
              onUpdate?.({ isPrivateListing: verified });

              if (verified !== persisted) {
                sonnerToast.error('Private Exclusive did not persist after refresh. Please restart backend and try again.');
              }
            }
          } catch {
            // ignore verification errors
          }
        } else if (key === 'timezone') {
          const persisted = returned?.timezone ?? value ?? 'America/New_York';
          setTimezone(String(persisted));
          onUpdate?.({ timezone: String(persisted) });
        } else if (key === 'mls_image_width') {
          const persisted = returned?.mls_image_width ?? returned?.mlsImageWidth ?? value;
          setMlsImageWidth(persisted === null || persisted === undefined ? '' : String(persisted));
          onUpdate?.({
            mls_image_width: persisted,
            mlsImageWidth: persisted,
          });
        } else {
          onUpdate?.({ meta: { ...(settingsShoot.meta || {}), [key]: value } });
        }
        sonnerToast.success('Setting updated');
      }
    } catch (err) {
      console.error('Toggle update failed', err);
      const message = err instanceof Error ? err.message : 'Failed to update';
      sonnerToast.error(message);
      throw err;
    } finally {
      setSavingToggleKey(null);
    }
  };

  const updateDownloadableSetting = async (mode: DownloadableMode) => {
    const previousMode = downloadableMode;
    const downloadable = mode === "unlocked";

    setDownloadableMode(mode);
    setSavingToggleKey("downloadable");

    try {
      const base = API_BASE_URL;
      const token = (typeof window !== 'undefined')
        ? (localStorage.getItem('authToken') || localStorage.getItem('token'))
        : null;

      const res = await fetch(`${base}/api/shoots/${shoot.id}`, {
        method: 'PATCH',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          downloadable,
          downloadable_mode: mode,
        }),
      });

      if (!res.ok) {
        const errorJson = await res.json().catch(() => null);
        const message =
          errorJson?.message
          || errorJson?.error
          || (errorJson?.errors ? Object.values(errorJson.errors).flat().join(' ') : null)
          || `Server ${res.status}`;
        throw new Error(message);
      }

      const successJson = await res.json().catch(() => null);
      const returned = successJson?.data || successJson;
      const persistedMode = hasDownloadableModeValue(returned)
        ? resolveDownloadableMode(returned as ShootData)
        : mode;

      setDownloadableMode(persistedMode);
      onUpdate?.({
        downloadable,
        downloadable_mode: persistedMode,
        downloadableMode: persistedMode,
        meta: {
          ...(settingsShoot.meta || {}),
          downloadable,
          downloadable_mode: persistedMode,
          downloadableMode: persistedMode,
        },
      });
      sonnerToast.success('Setting updated');
    } catch (err) {
      console.error('Downloadable update failed', err);
      setDownloadableMode(previousMode);
      const message = err instanceof Error ? err.message : 'Failed to update';
      sonnerToast.error(message);
    } finally {
      setSavingToggleKey(null);
    }
  };

  // ---------- Payment helpers: fetch/create invoice ----------
  const getAuthHeaders = () => {
    const token = localStorage.getItem('authToken');
    return token ? { Authorization: `Bearer ${token}`, Accept: 'application/json' } : { Accept: 'application/json' };
  };

  const fetchInvoiceForShoot = async (): Promise<InvoiceData | null> => {
    try {
      // Try a shoot-scoped endpoint first
      const res = await fetch(`${API_BASE_URL}/api/shoots/${shoot.id}/invoice`, {
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        const json = await res.json();
        const invoice: InvoiceData = json.data ?? json;
        console.log("Fetched invoice via /shoots/:id/invoice", invoice);
        return invoice;
      }

      // fallback to search invoices by shootId
      const res2 = await fetch(`${API_BASE_URL}/api/invoices?shootId=${shoot.id}`, {
        headers: getAuthHeaders(),
      });
      if (res2.ok) {
        const json2 = await res2.json();
        const items = json2.data ?? json2;
        if (Array.isArray(items) && items.length > 0) {
          console.log("Fetched invoice list and picked first", items[0]);
          return items[0] as InvoiceData;
        }
      }

      return null;
    } catch (err) {
      console.error("fetchInvoiceForShoot error", err);
      return null;
    }
  };

  const createInvoiceForShoot = async (): Promise<InvoiceData | null> => {
    try {
      // Minimal payload; adjust according to backend requirements
      const payload = {
        shootId: shoot.id,
        amount: settingsShoot?.payment?.totalQuote ?? settingsShoot?.payment?.baseQuote ?? 0,
        description: `Invoice for shoot ${shoot.id}`,
      };

      const res = await fetch(`${API_BASE_URL}/api/invoices`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        console.error("createInvoiceForShoot failed status", res.status);
        throw new Error(`Server ${res.status}`);
      }

      const json = await res.json();
      const created: InvoiceData = json.data ?? json;
      console.log("Created invoice", created);
      return created;
    } catch (err) {
      console.error("createInvoiceForShoot error", err);
      return null;
    }
  };

  // ---------- openPaymentDialog resilient flow ----------
  const openPaymentDialog = async () => {
    console.log("openPaymentDialog invoked", { isAdmin, isClient, localInvoice, currentInvoice });

    if (!(isAdmin || isClient)) {
      sonnerToast.error("You don't have permission to process payments");
      return;
    }

    if (localInvoice) {
      setPaymentDialogOpen(true);
      return;
    }

    sonnerToast.info("Searching for invoice...");
    // try fetch
    const fetched = await fetchInvoiceForShoot();
    if (fetched) {
      setLocalInvoice(fetched);
      // optionally inform parent
      if (onProcessPayment) {
        try { onProcessPayment(fetched); } catch (e) { /* ignore */ }
      }
      setPaymentDialogOpen(true);
      return;
    }

    // ask user to create invoice
    const create = window.confirm("No invoice found for this shoot. Would you like to create one now?");
    if (!create) {
      sonnerToast.error("No invoice available to process for this shoot");
      return;
    }

    sonnerToast("Creating invoice...");
    const created = await createInvoiceForShoot();
    if (created) {
      setLocalInvoice(created);
      if (onProcessPayment) {
        try { onProcessPayment(created); } catch (e) { /* ignore */ }
      }
      sonnerToast.success("Invoice created. You can now process payment.");
      setPaymentDialogOpen(true);
      return;
    }

    sonnerToast.error("Failed to create invoice");
    return;
  };

  const handlePaymentComplete = (payload: InvoicePaymentCompletePayload) => {
    const { invoiceId, paymentMethod, paymentDetails, paymentDate } = payload;
    // Close dialog
    setPaymentDialogOpen(false);

    let updatedInvoice = localInvoice;
    if (localInvoice && String(localInvoice.id) === String(invoiceId)) {
      const currentPaid = Math.max(Number(localInvoice.amountPaid ?? 0), 0);
      const currentBalance = Math.max(
        Number(localInvoice.balance ?? (localInvoice.amount - currentPaid)),
        0,
      );
      const appliedAmount = Math.min(Math.max(Number(payload.amount ?? currentBalance), 0), currentBalance);
      const nextAmountPaid = Math.min(currentPaid + appliedAmount, localInvoice.amount);
      const nextBalance = Math.max(localInvoice.amount - nextAmountPaid, 0);
      const isFullyPaid = nextBalance <= 0.01;
      updatedInvoice = {
        ...localInvoice,
        status: isFullyPaid ? 'paid' : 'pending',
        paymentMethod,
        paymentDetails: paymentDetails ?? localInvoice.paymentDetails,
        amountPaid: nextAmountPaid,
        balance: nextBalance,
        paidAt: isFullyPaid ? (paymentDate ?? localInvoice.paidAt) : localInvoice.paidAt,
      };
      setLocalInvoice(updatedInvoice);
      setIsMarkedPaid(isFullyPaid);
    }

    // notify parent
    if (onProcessPayment && updatedInvoice) {
      try { onProcessPayment(updatedInvoice); } catch (e) { /* ignore */ }
    }

    const methodLabel = formatPaymentMethod(paymentMethod, paymentDetails);
    sonnerToast.success(`Payment processed (${methodLabel}) for invoice ${invoiceId}`);
  };

  const updateGhostUsers = async (nextIds: string[]) => {
    setSavingToggleKey("ghost_user_ids");
    try {
      const token = (typeof window !== 'undefined')
        ? (localStorage.getItem('authToken') || localStorage.getItem('token'))
        : null;
      const response = await fetch(`${API_BASE_URL}/api/shoots/${shoot.id}`, {
        method: 'PATCH',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ ghost_user_ids: nextIds.map((id) => Number(id)) }),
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
      const returned = json?.data || json;
      const returnedRecord = asRecord(returned);
      const persistedGhostUsers = Array.isArray(returnedRecord.ghost_users)
        ? returnedRecord.ghost_users.map((value) => {
            const ghostUser = asRecord(value);
            return {
              id: String(ghostUser.id),
              name: String(ghostUser.name || 'Client'),
              email: typeof ghostUser.email === 'string' ? ghostUser.email : undefined,
              company: typeof (ghostUser.company || ghostUser.company_name) === 'string'
                ? String(ghostUser.company || ghostUser.company_name)
                : undefined,
            };
          })
        : ghostClientOptions
            .filter((client) => nextIds.includes(client.id))
            .map((client) => ({
              id: client.id,
              name: client.name,
              email: client.email || undefined,
              company: client.company || undefined,
            }));
      const persistedGhostUserIds = Array.isArray(returnedRecord.ghost_user_ids)
        ? returnedRecord.ghost_user_ids.map((id) => String(id))
        : persistedGhostUsers.map((ghostUser) => ghostUser.id);

      setSelectedGhostUserIds(persistedGhostUserIds);
      onUpdate?.({
        ghostUsers: persistedGhostUsers,
        ghostUserIds: persistedGhostUserIds,
        isGhostVisibleForUser: Boolean(returnedRecord.is_ghost_visible_for_user ?? returnedRecord.isGhostVisibleForUser),
      } as Partial<ShootData>);
      sonnerToast.success('Ghost users updated');
    } catch (error) {
      console.error('Failed to update ghost users', error);
      const message = error instanceof Error ? error.message : 'Failed to update ghost users';
      sonnerToast.error(message);
      throw error;
    } finally {
      setSavingToggleKey(null);
    }
  };

  const updateFeaturedSetting = async (nextValue: boolean) => {
    setSavingToggleKey('is_featured');
    try {
      const { state: persisted, requestedAt } = await saveFeaturedShoot(shoot.id, nextValue);
      setFeaturedState(persisted);
      onUpdate?.({
        is_featured: persisted.approved,
        isFeatured: persisted.approved,
        featured_pending: persisted.pending,
        featuredPending: persisted.pending,
        featured_requested_at: requestedAt,
        featuredRequestedAt: requestedAt,
        featured_homepage_images: persisted.images,
        featuredHomepageImages: persisted.images.map(image => ({ ...image, shootFileId: image.shoot_file_id })),
      });
      const { title, description } = featuredShootNotice(persisted);
      sonnerToast.success(title, { description });
    } catch (error) {
      console.error('Failed to update Featured Shoot', error);
      const message = error instanceof Error ? error.message : 'Failed to update Featured Shoot';
      sonnerToast.error(message);
      throw error;
    } finally {
      setSavingToggleKey(null);
    }
  };

  // Split shoot details omit files. Share Overview's visible edited files query,
  // which Media invalidates whenever the hero changes.
  const detailFiles = Array.isArray(settingsShoot.files) ? settingsShoot.files : [];
  const needsMedia = canManageFeaturedShoot && !detailFiles.length;
  const edited = useShootFiles(shoot.id, 'edited', {
    enabled: needsMedia,
    cacheKey: getShootFilesCacheKey(shoot),
  });
  const checkingCover = needsMedia && (edited.isPending || edited.isFetching);
  const coverLoadFailed = needsMedia && edited.isError;
  const coverFiles: DashboardImageFile[] = needsMedia ? edited.data ?? [] : detailFiles;
  const coverFile = checkingCover || coverLoadFailed ? undefined : coverFiles.find(file =>
    Boolean(file.is_cover ?? file.isCover) && !file.is_hidden && !file.is_client_hidden && !file.isClientHidden);
  const coverFileId = coverFile && Number.isFinite(Number(coverFile.id)) ? Number(coverFile.id) : null;
  // Prefer the current Media rendition over an older shoot preview. Path-only
  // detail files still need the presenter's signed hero URL.
  const filePreview = coverFile ? getImageUrl(coverFile, 'grid') : '';
  const heroPreview = coverFile ? normalizeImageUrl(shoot.heroImage || resolveFeaturedField(shoot, 'hero_image', 'heroImage')) : '';
  const coverPreview = needsMedia ? filePreview || heroPreview : heroPreview || filePreview;
  const coverScanStatus = coverFile ? asRecord(coverFile).scan_status : null;
  const coverEligible = Boolean(coverFile && isEditedDashboardImageFile(coverFile)
    && (!coverScanStatus || coverScanStatus === 'clean'));
  const homepageImages = featuredState.images;
  const heroImageSet =
    coverFileId !== null &&
    homepageImages[0]?.shoot_file_id === coverFileId;

  const setHomepageHero = async () => {
    if (!coverFileId) {
      sonnerToast.error('Set a cover image for this shoot in the Media tab first.');
      return;
    }

    setIsSavingFeaturedHero(true);
    try {
      const images = withHomepageCover({ featured_homepage_images: homepageImages }, coverFileId);
      const token = (typeof window !== 'undefined')
        ? (localStorage.getItem('authToken') || localStorage.getItem('token'))
        : null;
      const response = await fetch(`${API_BASE_URL}/api/shoots/${shoot.id}`, {
        method: 'PATCH',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          featured_homepage_images: images,
        }),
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
      const returned = json?.data || json || {};
      const persistedImages = normalizeFeaturedHomepageImages(returned as ShootData);
      if (persistedImages[0]?.shoot_file_id !== coverFileId) {
        throw new Error('The selected image was not saved as the project cover. Refresh and try again.');
      }
      setFeaturedState(previous => ({ ...previous, images: persistedImages }));
      onUpdate?.({
        featured_homepage_images: persistedImages,
        featuredHomepageImages: persistedImages,
      } as Partial<ShootData>);
      sonnerToast.success(featuredState.approved
        ? 'Homepage project cover updated.'
        : canApproveFeaturedShoot
          ? 'Project cover saved. Approve Featured Shoot to publish it on the website.'
          : 'Project cover saved. An admin must approve Featured Shoot to publish it.');
    } catch (error) {
      console.error('Failed to set homepage project cover', error);
      sonnerToast.error(error instanceof Error ? error.message : 'Failed to set homepage project cover');
    } finally {
      setIsSavingFeaturedHero(false);
    }
  };

  const selectedGhostClients = Array.from(
    new Map(
      [
        ...normalizeGhostUsers(shoot).map((ghostUser) => ({
          id: String(ghostUser.id),
          name: ghostUser.name,
          email: ghostUser.email || '',
          company: ghostUser.company || '',
        })),
        ...ghostClientOptions,
      ].map((client) => [client.id, client]),
    ).values(),
  ).filter((client) => selectedGhostUserIds.includes(client.id));

  const ghostClientChecklistOptions = ghostClientOptions.map((client) => ({
    id: client.id,
    label: client.name,
    description: client.email || 'No email available',
    meta: client.company || undefined,
  }));

  const handleGhostUsersChange = (nextIds: string[]) => {
    const previousIds = selectedGhostUserIds;
    setSelectedGhostUserIds(nextIds);
    void updateGhostUsers(nextIds).catch(() => {
      setSelectedGhostUserIds(previousIds);
    });
  };

  const saveMlsImageWidth = () => {
    const trimmedValue = mlsImageWidth.trim();
    if (trimmedValue === '') {
      void toggleSetting("mls_image_width", null);
      return;
    }

    const numericValue = Number(trimmedValue);
    if (!Number.isInteger(numericValue) || numericValue < 1 || numericValue > 10000) {
      sonnerToast.error('Enter an MLS image width between 1 and 10000 pixels.');
      setMlsImageWidth(resolveMlsImageWidth(shoot));
      return;
    }

    void toggleSetting("mls_image_width", numericValue).catch(() => {
      setMlsImageWidth(resolveMlsImageWidth(shoot));
    });
  };

  // ---------- render ----------
  return (
    <div className="space-y-6 w-full">
      {(shoot.autoDelivery ?? shoot.auto_delivery)?.available && (shoot.autoDelivery ?? shoot.auto_delivery)?.can_manage && <ShootAutoDeliverySettings key={`${shoot.id}:${auth.user?.id ?? ''}:${role}`} shoot={shoot} onUpdate={onUpdate} />}
      {canManageFeaturedShoot && (() => {
        const featuredAvailable = ['ready', 'delivered'].includes(normalizedStatus);
        const featuredDisabled = !featuredAvailable || isSavingFeaturedHero || savingToggleKey === 'is_featured'
          || (featuredState.approved && !canApproveFeaturedShoot);

        return (
          <div className="border rounded-lg p-3.5">
            <div className={`flex items-center justify-between gap-4 ${!featuredAvailable ? 'opacity-50' : ''}`}>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium">Featured Shoot</div>
                <div className="text-xs text-muted-foreground mt-0.5">
                  {featuredShootDescription(featuredState, {
                    canApprove: canApproveFeaturedShoot, available: featuredAvailable, isPrivate: isPrivateExclusive,
                  })}
                </div>
              </div>
              <Switch
                aria-label="Featured Shoot"
                checked={canApproveFeaturedShoot ? featuredState.approved : featuredState.approved || featuredState.pending}
                onCheckedChange={(checked: boolean) => {
                  if (!featuredAvailable) return;
                  const previousValue = featuredState;
                  setFeaturedState({ ...previousValue, approved: false, pending: checked });
                  void updateFeaturedSetting(checked).catch(() => {
                    setFeaturedState(previousValue);
                  });
                }}
                disabled={featuredDisabled}
                className="flex-shrink-0"
              />
            </div>
          </div>
        );
      })()}

      {canManageFeaturedShoot && (
        <div className="border rounded-lg p-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium">Homepage Project Cover</div>
              <div className="text-xs text-muted-foreground mt-0.5">
                {checkingCover ? 'Checking the Media hero image…'
                  : coverLoadFailed ? 'Could not load the Media hero image. Refresh to try again.'
                  : coverFileId
                  ? coverEligible
                    ? 'Use this cover in the homepage’s Recent Projects section and featured slideshow. Existing gallery images are preserved.'
                    : 'Choose a completed or verified image cleared for delivery as the Media cover first.'
                  : 'Choose a photo in Media → Set hero image, then return here to set the project cover.'}
              </div>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              {coverPreview ? (
                <img
                  src={coverPreview}
                  alt="Cover"
                  className="h-9 w-12 rounded object-cover border"
                  loading="lazy"
                />
              ) : null}
              {PUBLIC_SITE_URL ? (
                <Button variant="outline" size="sm" asChild className="h-8">
                  <a href={PUBLIC_SITE_URL} target="_blank" rel="noreferrer">
                    Preview <ExternalLink className="ml-1 h-3.5 w-3.5" />
                  </a>
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                onClick={setHomepageHero}
                disabled={isSavingFeaturedHero || savingToggleKey === 'is_featured' || !coverFileId || !coverEligible}
                className="h-8"
              >
                {isSavingFeaturedHero ? 'Setting…' : heroImageSet ? 'Update project cover' : 'Set project cover'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Private Exclusive Toggle */}
      {canManagePrivateExclusive && (
        <div className="border rounded-lg p-3.5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium">Private Exclusive</div>
              <div className="text-xs text-muted-foreground mt-0.5">
                Share this Private Exclusive listing with R/E Pro Photos clients
              </div>
              {!eligibleForPrivateExclusive && (
                <div className="text-xs text-muted-foreground mt-2">
                  Available only for delivered/completed shoots.
                </div>
              )}
            </div>
            <Switch
              checked={isPrivateExclusive}
              onCheckedChange={(checked: boolean) => {
                if (!eligibleForPrivateExclusive) return;
                const prev = isPrivateExclusive;
                setIsPrivateExclusive(checked);
                toggleSetting('is_private_listing', checked).catch(() => {
                  setIsPrivateExclusive(prev);
                });
              }}
              disabled={!eligibleForPrivateExclusive || savingToggleKey === 'is_private_listing'}
              className="flex-shrink-0"
            />
          </div>
        </div>
      )}

      {(isAdmin || isClient) && (
        <div className="border rounded-lg p-3.5 space-y-3">
          <div className="text-sm font-medium">Timezone</div>
          <div className="space-y-2">
            <Label htmlFor="timezone" className="text-xs">Timezone</Label>
            <Select
              value={timezone}
              onValueChange={(value) => {
                const previousTimezone = timezone;
                setTimezone(value);
                void toggleSetting("timezone", value).catch(() => {
                  setTimezone(previousTimezone);
                });
              }}
              disabled={savingToggleKey === 'timezone'}
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="America/New_York">Eastern Time (ET)</SelectItem>
                <SelectItem value="America/Chicago">Central Time (CT)</SelectItem>
                <SelectItem value="America/Denver">Mountain Time (MT)</SelectItem>
                <SelectItem value="America/Los_Angeles">Pacific Time (PT)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      )}

      {canManageGhostUsersResolved && (
        <div className="border rounded-lg p-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2">
                <div className="text-sm font-medium">Ghost User(s)</div>
                <Badge variant="outline" className="px-1.5 text-[10px]">
                  {selectedGhostClients.length}
                </Badge>
              </div>
              <div className="text-xs text-muted-foreground">
                Grant delivered-view access for this shoot and its tours to selected clients.
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="shrink-0"
              onClick={() => setGhostUserPickerOpen(true)}
              disabled={savingToggleKey === 'ghost_user_ids'}
            >
              Add new ghost user
            </Button>
          </div>

          {selectedGhostClients.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {selectedGhostClients.map((client) => (
                <Badge key={client.id} variant="secondary" className="gap-1 pr-1">
                  <span>{client.name}</span>
                  <button
                    type="button"
                    className="rounded-full p-0.5 hover:bg-black/10"
                    onClick={() => handleGhostUsersChange(selectedGhostUserIds.filter((id) => id !== client.id))}
                    disabled={savingToggleKey === 'ghost_user_ids'}
                    aria-label={`Remove ${client.name}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))}
            </div>
          ) : (
            <div className="mt-3 text-xs text-muted-foreground">
              No ghost users selected.
            </div>
          )}

          <Dialog open={ghostUserPickerOpen} onOpenChange={setGhostUserPickerOpen}>
            <DialogContent className="sm:max-w-2xl">
              <DialogHeader>
                <DialogTitle>Choose client</DialogTitle>
                <DialogDescription>
                  Search and select clients for delivered-view access. Changes save automatically.
                </DialogDescription>
              </DialogHeader>
              <MultiSelectChecklist
                options={ghostClientChecklistOptions}
                value={selectedGhostUserIds}
                onChange={handleGhostUsersChange}
                placeholder="No ghost users selected."
                searchPlaceholder="Search clients..."
                emptyMessage="No client accounts available."
                disabled={savingToggleKey === 'ghost_user_ids'}
                maxHeightClassName="max-h-[55vh]"
              />
            </DialogContent>
          </Dialog>
        </div>
      )}

      {/* Settings */}
      {isAdmin && (
        <div className="min-w-0 space-y-4">
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">Settings</h3>
            
            {/* Downloadable Access */}
            <div className="border rounded-lg p-3.5">
              <div className="space-y-3">
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium">Downloadable</div>
                  <div className="text-xs text-muted-foreground mt-0.5">
                    Allow clients to download media files
                  </div>
                </div>
                <ToggleGroup
                  type="single"
                  value={downloadableMode}
                  onValueChange={(value) => {
                    if (!value || value === downloadableMode) {
                      return;
                    }
                    void updateDownloadableSetting(value as DownloadableMode);
                  }}
                  disabled={savingToggleKey === "downloadable"}
                  className="grid w-full grid-cols-3 gap-0 overflow-hidden rounded-md border bg-muted/30 p-1"
                >
                  <ToggleGroupItem
                    value="automatic"
                    aria-label="Automatic downloadable access"
                    className="h-9 rounded-sm border-0 text-xs font-medium text-muted-foreground data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-sm"
                  >
                    Automatic
                  </ToggleGroupItem>
                  <ToggleGroupItem
                    value="unlocked"
                    aria-label="Unlocked downloadable access"
                    className="h-9 rounded-sm border-0 text-xs font-medium text-muted-foreground data-[state=on]:bg-emerald-600 data-[state=on]:text-white data-[state=on]:shadow-sm"
                  >
                    Unlocked
                  </ToggleGroupItem>
                  <ToggleGroupItem
                    value="locked"
                    aria-label="Locked downloadable access"
                    className="h-9 rounded-sm border-0 text-xs font-medium text-muted-foreground data-[state=on]:bg-rose-600 data-[state=on]:text-white data-[state=on]:shadow-sm"
                  >
                    Locked
                  </ToggleGroupItem>
                </ToggleGroup>
              </div>
            </div>

            {canApproveFeaturedShoot && typeof shoot.require_full_payment_before_downloads === 'boolean' &&
              <ShootDownloadPaymentSetting key={`${shoot.id}:${auth.user?.id ?? ''}`} shoot={shoot} onUpdate={onUpdate} />}

            {/* Property Details */}
            <div className="border rounded-lg p-3.5 space-y-3">
              <div className="text-sm font-medium">MLS Image Settings</div>
              <div className="space-y-2">
                <Label htmlFor="mls_image_width" className="text-xs">MLS Image Width (px)</Label>
                <Input
                  id="mls_image_width"
                  type="number"
                  placeholder="1920"
                  value={mlsImageWidth}
                  className="h-8 text-xs"
                  min={1}
                  max={10000}
                  onChange={(e) => {
                    setMlsImageWidth(e.target.value);
                  }}
                  onBlur={saveMlsImageWidth}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.currentTarget.blur();
                    }
                  }}
                  disabled={savingToggleKey === 'mls_image_width'}
                />
              </div>
            </div>

            {/* RE Naming */}
            <div className="border rounded-lg p-3.5 space-y-3">
              <div className="text-sm font-medium">RE Naming</div>
              <div className="space-y-2">
                <Label htmlFor="vs_naming" className="text-xs">Naming Convention</Label>
                <Input
                  id="vs_naming"
                  type="text"
                  placeholder="e.g., {address}_{date}_{sequence}"
                  defaultValue={settingsShoot?.vs_naming || ''}
                  className="h-8 text-xs"
                  onChange={(e) => {
                    toggleSetting("vs_naming", e.target.value);
                  }}
                />
              </div>
            </div>

            {/* Custom Filename */}
            <div className="border rounded-lg p-3.5 space-y-3">
              <div className="text-sm font-medium">Custom Filename</div>
              <div className="space-y-2">
                <Label htmlFor="custom_filename" className="text-xs">Filename Pattern</Label>
                <Input
                  id="custom_filename"
                  type="text"
                  placeholder="e.g., {property}_{type}_{number}"
                  defaultValue={settingsShoot?.custom_filename || ''}
                  className="h-8 text-xs"
                  onChange={(e) => {
                    toggleSetting("custom_filename", e.target.value);
                  }}
                />
              </div>
            </div>

            {/* Hide Proof */}
            <div className="border rounded-lg p-3.5">
              <div className="flex items-center justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium">Hide Proof</div>
                  <div className="text-xs text-muted-foreground mt-0.5">
                    Hide proof images from client view
                  </div>
                </div>
                <Switch
                  checked={settingsShoot?.hide_proof || false}
                  onCheckedChange={(checked: boolean) => {
                    toggleSetting("hide_proof", checked);
                  }}
                  className="flex-shrink-0"
                />
              </div>
            </div>

            {/* Auto-Edit Option */}
            <ShootAutoEditSettings shoot={settingsShoot} onUpdate={onUpdate} />
          </div>
        </div>
      )}

      {/* PaymentDialog (reused shared component). */}
      <PaymentDialog
        invoice={localInvoice}
        isOpen={paymentDialogOpen}
        onClose={() => setPaymentDialogOpen(false)}
        onPaymentComplete={handlePaymentComplete}
        shootId={shoot.id}
        shootAddress={shoot?.location?.fullAddress || shoot?.location?.address}
        shootServices={Array.isArray(shoot.services) ? (shoot.services as unknown[]).map(resolveServiceName).filter(Boolean) : []}
        clientName={shoot?.client?.name}
        clientEmail={shoot?.client?.email}
      />
    </div>
  );
}

export default ShootSettingsTab;
