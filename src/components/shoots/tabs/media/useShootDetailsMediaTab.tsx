import { createMediaOrderSaveDeduplicator, enqueueShootMediaOrderSave } from './mediaOrderSaveQueue';
import { usePendingMediaOrderFlush } from './usePendingMediaOrderFlush';
import { useMediaOrderState } from './useMediaOrderState';
import type { StagedMediaDrop } from './stagedMediaDrop';
import { ShootMediaEmptyState } from './ShootMediaEmptyState';
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';

import { Button } from '@/components/ui/button';
import { Upload } from 'lucide-react';

import { ShootData } from '@/types/shoots';
import { useAuth } from '@/components/auth/AuthProvider';
import { canAccessOverviewVideoEmbedsOnShoot, isPhotoOnlyEditorOnShoot, isVideoOnlyEditorOnShoot } from '@/utils/shootEditorAssignments';
import { canDeleteMediaFile, canDeleteMediaSelection } from './mediaDeletePermissions';
import { useToast } from '@/hooks/use-toast';
import { useMediaQuery } from '@/hooks/use-media-query';
import { API_BASE_URL } from '@/config/env';
import { getApiHeaders } from '@/services/api';
// FileUploader import removed - using RawUploadSection and EditedUploadSection instead

import { useUpload } from '@/context/UploadContext';


import { autoenhanceService, type EditingType } from '@/services/autoenhanceService';

import { canInteractWithMediaFile, canManageMediaVisibility, canReorderMediaFile, canSetMediaHero } from './mediaPresentationPermissions';
import { mergeMediaContextOrder } from './mediaContextOrder';
import { getMediaDownloadPermissions } from './mediaDownloadPermissions';
import { isSalesRepRole } from '@/utils/shootManagementAccess';
import { type MediaFile } from '@/hooks/useShootFiles';
import { useQueryClient } from '@tanstack/react-query';

import { buildRawPhotoStackIndex } from './rawPhotoStacks';
import { MediaGrid } from './MediaGrid';
import { MediaServiceSections } from './MediaServiceSections';
import { ClientWorkInProgressPanel } from './ClientWorkInProgressPanel';

import {
  getMediaImageUrl as getImageUrl,
  getMediaSrcSet as getSrcSet,
  getDisplayMediaFilename,
  getMediaViewerImageUrl,
  isPreviewableImage,
  buildMediaFilesFingerprint,
} from './mediaPreviewUtils';
import VideoThumbnail from '../../VideoThumbnail';

import { EditedUploadSection, RawUploadSection } from './MediaUploadSections';
import { useShootMediaSelectionState } from './useShootMediaSelectionState';
import { useShootMediaDerivedData } from './useShootMediaDerivedData';
import {
  buildManualBaselineIds,
  sortMediaFiles,
  type MediaSortOrder,
} from './mediaSort';
import { markMenuOptions, useShootMediaActions, type DownloadPopupState } from './useShootMediaActions';
import { ShootDetailsMediaTabView } from './ShootDetailsMediaTabView';
import { ShootDetailsMediaTabDialogs } from './ShootDetailsMediaTabDialogs';
import { BatchRenameDialog } from './BatchRenameDialog';
import { PostRenameBatchDialog } from './PostRenameBatchDialog';
import { usePostRenameBatchPrompt } from './usePostRenameBatchPrompt';
import { useShootMediaRailEvents } from './useShootMediaRailEvents';
import { MEDIA_BATCH_RENAME_API_ENABLED } from '@/features/media-filename-rename/featureFlag';
import { getShootServiceItems } from '@/utils/shootServiceItems';
import { getShootDeliveryProgress, serviceHasReleasedContent } from '@/utils/shootDeliveryProgress';
import { getShootClientReleaseAccess } from '../../details/shootClientReleaseAccess';
import { canShowIguideMedia } from './iguideMediaVisibility';
import { useShootFileScanStatusRenderer } from './useShootFileScanStatusRenderer';
import { useUnitMediaScope, useScopedShootFiles } from '@/features/shoot-units/useUnitMediaScope';
import { canSeeUploadSummaries, getShootMediaRequirements } from './shootMediaRequirements';
import { ShootUploadSummaries } from './ShootUploadSummaries';
import { PageSearch } from '@/components/search/PageSearch';
import { useContextualSearch } from '@/components/search/searchContext';
import { filterMediaSearch } from './mediaSearch';

interface ShootDetailsMediaTabProps {
  contextualSearch?: boolean;
  requestMediaFocus?: boolean;
  shoot: ShootData;
  isAdmin: boolean;
  isPhotographer: boolean;
  isEditor: boolean;
  isClient: boolean;
  isClientReleaseLocked?: boolean;
  role: string;
  onShootUpdate: () => void;
  onPayNow?: () => void;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  onSelectionChange?: (selectedIds: string[]) => void;
  displayTab?: 'uploaded' | 'edited';
  onDisplayTabChange?: (tab: 'uploaded' | 'edited') => void;
}

type MediaSubTab =
  | 'photos'
  | 'videos'
  | 'iguide'
  | 'floorplans'
  | 'virtualStaging'
  | 'greenGrass'
  | 'twilight'
  | 'drone'
  | 'extras';

type ShootMediaTabSource = ShootData & {
  editor_notes?: string;
  editorNotes?: string;
  status?: string;
  raw_photo_count?: number;
  edited_photo_count?: number;
};

const CLIENT_PROGRESS_STEPS = [
  {
    key: 'requested',
    stageLabel: 'Requested',
    label: 'Awaiting confirmation',
    description: "We're waiting for your shoot request to be confirmed.",
    percent: 10,
  },
  {
    key: 'scheduled',
    stageLabel: 'Scheduled',
    label: 'Shoot scheduled',
    description: 'Your shoot is booked and waiting for the next workflow update.',
    percent: 30,
  },
  {
    key: 'editing',
    stageLabel: 'Editing',
    label: 'Editing in progress',
    description: 'Your photos are currently being edited.',
    percent: 60,
  },
  {
    key: 'ready',
    stageLabel: 'Ready',
    label: 'Ready',
    description: "Everything is complete and your shoot is ready.",
    percent: 100,
  },
] as const;

type ClientProgressStageKey = (typeof CLIENT_PROGRESS_STEPS)[number]['key'];

// MediaFile interface is imported from useShootFiles hook

export function useShootDetailsMediaTab({
  contextualSearch: bindContextualSearch = false,
  shoot: fullShoot,
  isAdmin,
  isPhotographer,
  isEditor,
  isClient,
  isClientReleaseLocked = getShootClientReleaseAccess(fullShoot, isClient).isClientReleaseLocked,
  role,
  onShootUpdate,
  onPayNow,
  isExpanded = false,
  onToggleExpand,
  onSelectionChange,
  requestMediaFocus = false,
  displayTab: controlledDisplayTab,
  onDisplayTabChange,
}: ShootDetailsMediaTabProps) {
  const { shoot, activeUnitId } = useUnitMediaScope(fullShoot);
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const contextualSearch = useContextualSearch();
  const [mediaQuery, setMediaQuery] = useState('');
  const effectiveMediaQuery = bindContextualSearch && contextualSearch?.enabled ? mediaQuery : '';
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { trackUpload, uploads } = useUpload();
  const { user: authUser } = useAuth();
  const presentationRole = role;
  // Video-only editors retain their raw video lane and can read final images.
  const isVideoOnlyEditor = useMemo(
    () => !requestMediaFocus && isVideoOnlyEditorOnShoot(shoot, authUser ?? { id: undefined, role }),
    [authUser, role, shoot, requestMediaFocus],
  );
  // Photo-only editors (editor_id / editing_capabilities:photo) keep Photos; hide Video lane.
  const isPhotoOnlyEditor = useMemo(
    () => !requestMediaFocus && isPhotoOnlyEditorOnShoot(shoot, authUser ?? { id: undefined, role }),
    [authUser, role, shoot, requestMediaFocus],
  );
  // Default tab: clients → edited; video-only editors → Raw Uploads (video lane); else uploaded
  const defaultTab = isClient ? 'edited' : 'uploaded';
  const shootFilesCacheKey = [
    shoot.payment?.paymentStatus ?? 'unknown',
    shoot.payment?.totalPaid ?? shoot.totalPaid ?? 0,
    shoot.updatedAt ?? '',
    getShootServiceItems(shoot)
      .map((item) => [
        item.id,
        item.shootServiceId ?? '',
        item.workflowStatus ?? '',
        item.deliveryStatus ?? '',
        item.paymentStatus ?? '',
        item.isUnlockedForDelivery ? '1' : '0',
      ].join('|'))
      .join(';'),
  ].join(':');
  const [activeSubTab, setActiveSubTab] = useState<'uploaded' | 'edited' | 'upload'>(defaultTab);
  const [internalDisplayTab, setInternalDisplayTab] = useState<'uploaded' | 'edited'>(defaultTab);
  const [uploadedMediaTab, setUploadedMediaTab] = useState<MediaSubTab>(isVideoOnlyEditor ? 'videos' : 'photos');
  const [editedMediaTab, setEditedMediaTab] = useState<MediaSubTab>(isVideoOnlyEditor ? 'videos' : 'photos');
  const displayTab = controlledDisplayTab ?? internalDisplayTab;
  const setDisplayTab = useCallback(
    (nextTab: 'uploaded' | 'edited') => {
      setInternalDisplayTab(nextTab);
      onDisplayTabChange?.(nextTab);
    },
    [onDisplayTabChange],
  );
  const [downloading, setDownloading] = useState(false);
  const [downloadPopup, setDownloadPopup] = useState<DownloadPopupState>({
    visible: false,
    status: 'processing',
    blobUrl: null,
    filename: '',
    fileCount: 0,
    sizeLabel: '',
  });
  const [showAiEditDialog, setShowAiEditDialog] = useState(false);
  const [editingTypes, setEditingTypes] = useState<EditingType[]>([]);
  const [selectedEditingType, setSelectedEditingType] = useState<string>('');
  const [submittingAiEdit, setSubmittingAiEdit] = useState(false);
  const [editingNotesValue, setEditingNotesValue] = useState(() => {
    const mediaShoot = shoot as ShootMediaTabSource;
    return String(mediaShoot.editor_notes || mediaShoot.editorNotes || (typeof shoot.notes === 'object' && shoot.notes?.editingNotes) || '');
  });
  const [requestManagerOpen, setRequestManagerOpen] = useState(false);
  const [rawFiles, setRawFiles] = useState<MediaFile[]>([]);
  const [editedFiles, setEditedFiles] = useState<MediaFile[]>([]);
  const mediaRequirements = useMemo(() => getShootMediaRequirements(shoot, rawFiles,
    isPhotographer ? { id: authUser?.id, role: 'photographer' } : undefined), [shoot, rawFiles, isPhotographer, authUser?.id]);
  const clientUnlockedServiceIds = useMemo(() => {
    if (!isClient) return new Set<string>();

    return new Set(
      getShootServiceItems(shoot)
        .filter((item) => {
          const deliveryStatus = String(item.deliveryStatus ?? '').toLowerCase();
          const workflowStatus = String(item.workflowStatus ?? '').toLowerCase();

          return (
            item.isDeliverable &&
            item.isUnlockedForDelivery &&
            (serviceHasReleasedContent(item) || ['ready', 'delivered'].includes(deliveryStatus)) &&
            workflowStatus !== 'cancelled'
          );
        })
          .flatMap((item) => [item.id, item.shootServiceId].filter(Boolean).map(String)),
    );
  }, [isClient, shoot]);
  const hasClientUnlockedServiceDelivery = isClient && clientUnlockedServiceIds.size > 0;
  const effectiveClientReleaseLocked = isClientReleaseLocked;
  // The API supplies released, role-scoped previews and per-file entitlements.
  // One paid service must not hide other delivered watermarked previews.
  const clientVisibleEditedFiles = editedFiles;
  const {
    uploadedPhotos,
    uploadedVideos,
    editedPhotos,
    editedVideos,
    uploadedFloorplans,
    editedFloorplans,
    uploadedVirtualStaging,
    editedVirtualStaging,
    uploadedGreenGrass,
    editedGreenGrass,
    uploadedTwilight,
    editedTwilight,
    uploadedDrone,
    editedDrone,
    uploadedExtras,
    editedExtras,
    iguideUrl,
    iguideFloorplans,
    iguideSync,
    shootHasVideoService,
    canDownload,
    showUploadTab,
    currentDisplayedFiles,
    isVideoFile,
  } = useShootMediaDerivedData({
    shoot,
    rawFiles,
    editedFiles: clientVisibleEditedFiles,
    displayTab,
    uploadedMediaTab,
    editedMediaTab,
    isAdmin,
    isPhotographer,
    isEditor,
    isClient,
    isClientReleaseLocked: effectiveClientReleaseLocked,
    role,
  });
  const showIguideMedia = canShowIguideMedia({
    iguideUrl,
    isAdmin,
    isClient,
    isEditor,
    offlinePackage: iguideSync.offlinePackage,
  });
  const iguideFloorplanTargets = isAdmin && !isClient && !isEditor
    ? getShootServiceItems(shoot).flatMap(item => {
        if (!item.shootServiceId || !item.source.can_add_iguide_floorplan) return [];
        const fileBelongsToLine = (file: MediaFile) => String(file.shoot_service_id) === item.shootServiceId;
        return [{ id: item.shootServiceId, name: item.name,
          tourStatus: item.source.delivery_components?.find(part => part.kind === 'tour')?.status,
          manualCount: editedFloorplans.filter(file => fileBelongsToLine(file) && file.media_source !== 'iguide').length }];
      })
    : [];
  const importedIguideFloorplans = new Set(editedFloorplans.filter(file => file.media_source === 'iguide')
    .map(file => file.provider_asset_key ?? file.id)).size;
  const iguideFloorplanOperations = iguideFloorplanTargets.length > 0 ? {
    targets: iguideFloorplanTargets,
    linked: Boolean(iguideSync.propertyId && iguideSync.lastSyncedAt),
    providerLinkSaved: Boolean(iguideUrl),
    imported: importedIguideFloorplans,
    expected: iguideFloorplans.length + importedIguideFloorplans,
  } : undefined;
  const showIguidePanel = showIguideMedia || Boolean(iguideFloorplanOperations);
  const clientEditedMediaTabs = useMemo(
    () =>
      [
        { id: 'photos' as MediaSubTab, label: `Photos (${editedPhotos.length})` },
        (!isPhotoOnlyEditor && (shootHasVideoService || editedVideos.length > 0))
          ? { id: 'videos' as MediaSubTab, label: `Video (${editedVideos.length})` }
          : null,
        showIguidePanel
          ? { id: 'iguide' as MediaSubTab, label: 'iGUIDE' }
          : null,
        !isEditor && (editedFloorplans.length > 0 || iguideFloorplans.length > 0)
          ? {
              id: 'floorplans' as MediaSubTab,
              label: `Floor Plans (${editedFloorplans.length + iguideFloorplans.length})`,
            }
          : null,
        editedVirtualStaging.length > 0
          ? {
              id: 'virtualStaging' as MediaSubTab,
              label: `Virtual Staging (${editedVirtualStaging.length})`,
            }
          : null,
        editedGreenGrass.length > 0
          ? { id: 'greenGrass' as MediaSubTab, label: `Green Grass (${editedGreenGrass.length})` }
          : null,
        editedTwilight.length > 0
          ? { id: 'twilight' as MediaSubTab, label: `Twilight (${editedTwilight.length})` }
          : null,
        editedDrone.length > 0
          ? { id: 'drone' as MediaSubTab, label: `Drone (${editedDrone.length})` }
          : null,
        editedExtras.length > 0
          ? { id: 'extras' as MediaSubTab, label: `Extras (${editedExtras.length})` }
          : null,
      ].filter((tab): tab is { id: MediaSubTab; label: string } => Boolean(tab)),
    [
      editedDrone.length,
      editedExtras.length,
      editedFloorplans.length,
      editedGreenGrass.length,
      editedPhotos.length,
      editedTwilight.length,
      editedVideos.length,
      editedVirtualStaging.length,
      iguideFloorplans.length,
      isEditor,
      isPhotoOnlyEditor,
      showIguidePanel,
      shootHasVideoService,
    ],
  );
  // Whether tiles are draggable right now. Separate from `sortOrder` because
  // stopping the drag interaction must not throw away the manual arrangement:
  // the grid stays in manual order, it just stops accepting drags.
  const [isDragMode, setIsDragMode] = useState(false);
  const [sortSaveStatus, setSortSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const sortSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sortSavedResetRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasPendingManualOrder = useRef(false);
  const latestManualOrder = useRef('');
  const mediaOrderMounted = useRef(true);
  const pendingOrderSave = useRef(createMediaOrderSaveDeduplicator<boolean | undefined>());
  const [mediaViewMode, setMediaViewMode] = useState<'list' | 'grid'>(() => {
    try { return (localStorage.getItem('media-view-mode') as 'list' | 'grid') || 'list'; } catch { return 'list'; }
  });
  const toggleMediaViewMode = (mode: 'list' | 'grid') => {
    setMediaViewMode(mode);
    try {
      localStorage.setItem('media-view-mode', mode);
    } catch {
      // Ignore unavailable localStorage in restricted/private browsing contexts.
    }
  };
  const [stagedDrop, setStagedDrop] = useState<StagedMediaDrop>();
  const clearStagedDrop = useCallback(() => setStagedDrop(undefined), []);
  useEffect(clearStagedDrop, [shoot.id, clearStagedDrop]);
  const [dragOverTab, setDragOverTab] = useState<'uploaded' | 'edited' | null>(null);
  const [directUploading, setDirectUploading] = useState(false);
  const [directUploadProgress, setDirectUploadProgress] = useState(0);
  const [directUploadTotal, setDirectUploadTotal] = useState(0);
  const [directUploadCompleted, setDirectUploadCompleted] = useState(0);
  const dragCounterRef = useRef(0);
  const {
    selectedFiles,
    setSelectedFiles,
    viewerOpen,
    setViewerOpen,
    viewerIndex,
    setViewerIndex,
    viewerFiles,
    setViewerFiles,
    openViewer,
    toggleSelection,
    clearSelection,
  } = useShootMediaSelectionState({ onSelectionChange });
  const sortSelectionScope = `${shoot.id}:${activeUnitId ?? ''}:${displayTab}`;
  const latestSortSelection = useRef({ count: selectedFiles.size, scope: sortSelectionScope, desktop: isDesktop });
  latestSortSelection.current = { count: selectedFiles.size, scope: sortSelectionScope, desktop: isDesktop };
  // A search change must not leave an invisible selection available for bulk actions.
  useEffect(() => { clearSelection(); }, [effectiveMediaQuery, clearSelection]);
  const [viewerSourceTab, setViewerSourceTab] = useState<'uploaded' | 'edited'>('uploaded');
  const [viewerStacks, setViewerStacks] = useState<ReadonlyMap<string, number[]>>();
  const [batchRenameOpen, setBatchRenameOpen] = useState(false);
  const openViewerWithSource = useCallback(
    (index: number, files: MediaFile[], source: 'uploaded' | 'edited' = displayTab, stacks?: ReadonlyMap<string, number[]>) => {
      setViewerSourceTab(source);
      setViewerStacks(stacks);
      openViewer(index, files);
    },
    [displayTab, openViewer],
  );

  useEffect(() => {
    if (controlledDisplayTab) {
      setInternalDisplayTab(controlledDisplayTab);
    }
  }, [controlledDisplayTab]);

  useEffect(() => {
    if (activeSubTab !== 'upload' && activeSubTab !== displayTab) {
      setActiveSubTab(displayTab);
    }
  }, [activeSubTab, displayTab]);

  useEffect(() => {
    clearSelection();
  }, [clearSelection, displayTab]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOpenUpload = (event: Event) => {
      const detail = (event as CustomEvent<{ shootId?: string | number; displayTab?: 'uploaded' | 'edited' }>).detail;
      if (String(detail?.shootId ?? '') !== String(shoot.id)) return;
      const target = detail?.displayTab === 'uploaded' ? 'uploaded' : 'edited';
      setDisplayTab(target);
      setActiveSubTab('upload');
    };
    window.addEventListener('shoot-media-open-upload', handleOpenUpload);
    return () => window.removeEventListener('shoot-media-open-upload', handleOpenUpload);
  }, [setDisplayTab, shoot.id]);

  useEffect(() => {
    if (!isClient) {
      return;
    }

    const availableIds = clientEditedMediaTabs.map((tab) => tab.id);
    if (availableIds.length === 0) {
      if (editedMediaTab !== 'photos') {
        setEditedMediaTab('photos');
      }
      return;
    }

    if (availableIds.includes(editedMediaTab)) {
      return;
    }

    setEditedMediaTab(availableIds[0]);
  }, [clientEditedMediaTabs, editedMediaTab, isClient]);

  // Raw uploads remain video-only; Edited also exposes reference images.
  useEffect(() => {
    if (!isVideoOnlyEditor) return;
    if (uploadedMediaTab === 'photos') setUploadedMediaTab('videos');
  }, [isVideoOnlyEditor, uploadedMediaTab]);

  // Photo-only editors: keep Photos lane; never land on Video sub-tabs.
  useEffect(() => {
    if (!isPhotoOnlyEditor) return;
    if (uploadedMediaTab === 'videos') setUploadedMediaTab('photos');
    if (editedMediaTab === 'videos') setEditedMediaTab('photos');
  }, [editedMediaTab, isPhotoOnlyEditor, uploadedMediaTab]);

  // Load editing types - only for admin/editor users (clients don't have access)
  const canAccessAutoenhance = ['admin', 'superadmin', 'editing_manager', 'editor'].includes(role || '');
  
  useEffect(() => {
    if (!canAccessAutoenhance) return;
    
    const loadEditingTypes = async () => {
      try {
        const types = await autoenhanceService.getEditingTypes();
        setEditingTypes(types);
        if (types.length > 0) {
          setSelectedEditingType(types[0].id);
        }
      } catch (error) {
        // Silently fail - editing types are optional and may not be configured
      }
    };
    loadEditingTypes();
  }, [canAccessAutoenhance]);

  // Load files using React Query hooks for deduplication and caching
  const rawFilesEnabled = Boolean(shoot.id) && !isClient;
  const { data: rawFilesData = [], allData: allRawFiles = [], isLoading: rawLoading } = useScopedShootFiles(fullShoot, activeUnitId, 'raw', {
    enabled: rawFilesEnabled,
    cacheKey: shootFilesCacheKey,
  });
  const { data: editedFilesData = [], allData: allEditedFiles = [], isLoading: editedLoading } = useScopedShootFiles(fullShoot, activeUnitId, 'edited', {
    refetchInterval: ['editing', 'review'].includes(String(fullShoot.status)) ? 5000 : false,
    enabled: Boolean(shoot.id),
    includeHidden: true,
    cacheKey: shootFilesCacheKey,
  });
  const rawStacks = useMemo(() => displayTab === 'uploaded' ? buildRawPhotoStackIndex(allRawFiles, fullShoot) : undefined, [allRawFiles, displayTab, fullShoot]);
  const unassignedFiles = useMemo(() => isClient ? [] : (displayTab === 'uploaded' ? allRawFiles : allEditedFiles)
    .filter(file => !(file.shoot_service_id ?? file.shootServiceId)), [allEditedFiles, allRawFiles, displayTab, isClient]);

  const mergeUniqueFiles = (baseFiles: MediaFile[], extraFiles: MediaFile[]): MediaFile[] => {
    if (extraFiles.length === 0) return baseFiles;
    const seen = new Set(baseFiles.map((file) => String(file.id)));
    const merged = [...baseFiles];
    for (const file of extraFiles) {
      const id = String(file.id);
      if (seen.has(id)) continue;
      seen.add(id);
      merged.push(file);
    }
    return merged;
  };

  const editedFloorplanFiles = useMemo(
    () => editedFilesData.filter((file) => String(file.media_type || '').toLowerCase() === 'floorplan'),
    [editedFilesData],
  );
  const uploadedFilesData = useMemo(
    () => mergeUniqueFiles(rawFilesData, editedFloorplanFiles),
    [editedFloorplanFiles, rawFilesData],
  );

  // Update local state when data changes - use JSON.stringify to detect actual content changes
  // This prevents infinite loops from new array references with same content
  const rawFilesRef = useRef<string>('');
  useEffect(() => {
    const newRawFilesJson = buildMediaFilesFingerprint(uploadedFilesData);
    if (rawFilesRef.current !== newRawFilesJson) {
      rawFilesRef.current = newRawFilesJson;
      setRawFiles(uploadedFilesData);
    }
  }, [uploadedFilesData]);

  const editedFilesRef = useRef<string>('');
  useEffect(() => {
    const newEditedFilesJson = buildMediaFilesFingerprint(editedFilesData);
    if (editedFilesRef.current !== newEditedFilesJson) {
      editedFilesRef.current = newEditedFilesJson;
      setEditedFiles(editedFilesData);
    }
  }, [editedFilesData]);

  const getAllFiles = useCallback(
    () => [...rawFiles, ...clientVisibleEditedFiles],
    [clientVisibleEditedFiles, rawFiles],
  );
  const getSortableFiles = useCallback(
    () => (isClient ? [...clientVisibleEditedFiles] : [...rawFiles, ...clientVisibleEditedFiles]).filter(file => canReorderMediaFile(file, presentationRole)),
    [clientVisibleEditedFiles, isClient, rawFiles, presentationRole],
  );
  const orderingFiles = useMemo(() => getAllFiles(), [getAllFiles]);
  const { sortOrder, setSortOrder: setSortOrderRaw, manualOrder, setManualOrder, acceptSavedOrder } =
    useMediaOrderState(shoot.id, orderingFiles, hasPendingManualOrder,
      Number(fullShoot.mediaOrderVersion ?? 0) > 0 || (displayTab === 'edited' &&
        (Boolean(fullShoot.completedDate) || ['completed', 'delivered', 'finalized'].includes(String(fullShoot.status)))));

  useEffect(() => { latestManualOrder.current = manualOrder.join(','); }, [manualOrder]);

  const persistManualOrder = useCallback(
    (nextOrder: string[]) => pendingOrderSave.current(nextOrder.join(','), async () => {
      const sortableFiles = getSortableFiles();
      const sortableFileIds = new Set(sortableFiles.map((file) => file.id));
      const numericFileIds = nextOrder
        .filter((id) => sortableFileIds.has(id))
        .map((id) => Number.parseInt(id, 10))
        .filter((id) => Number.isFinite(id));

      if (numericFileIds.length === 0) {
        return;
      }

      if (mediaOrderMounted.current) setSortSaveStatus('saving');
      const headers = getApiHeaders();

      try {
        const response = await enqueueShootMediaOrderSave(shoot.id, () => fetch(`${API_BASE_URL}/api/shoots/${shoot.id}/files/reorder`, {
          method: 'PATCH',
          headers,
          keepalive: true,
          body: JSON.stringify({ file_ids: numericFileIds }),
        }));

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({ message: 'Failed to save file order' }));
          throw new Error(errorData.message || 'Failed to save file order');
        }

        // A reopened pane can be using these queries while this old save completes.
        queryClient.invalidateQueries({ queryKey: ['shootFiles', shoot.id, 'raw'] });
        queryClient.invalidateQueries({ queryKey: ['shootFiles', shoot.id, 'edited'] });
        queryClient.invalidateQueries({ queryKey: ['shootFiles', shoot.id, 'all'] });

        // A closed pane or newer drag must not receive an older save's UI state.
        if (!mediaOrderMounted.current || latestManualOrder.current !== nextOrder.join(',')) return false;

        // 1-based, matching what the server persists, so the local copy and a
        // subsequent refetch agree on positions.
        const orderMap = new Map(numericFileIds.map((id, index) => [String(id), index + 1]));
        const applyOrder = (files: MediaFile[]) =>
          files.map((file) =>
            orderMap.has(file.id) ? { ...file, sort_order: orderMap.get(file.id) ?? file.sort_order ?? 0 } : file,
          );

        if (!isClient) {
          setRawFiles((prev) => applyOrder(prev));
        }
        setEditedFiles((prev) => applyOrder(prev));
        hasPendingManualOrder.current = false;
        acceptSavedOrder();

        setSortSaveStatus('saved');
        return true;
      } catch (error: unknown) {
        if (!mediaOrderMounted.current || latestManualOrder.current !== nextOrder.join(',')) return false;
        setSortSaveStatus('error');
        toast({
          title: 'Sort order update failed',
          description: error instanceof Error ? error.message : 'Failed to save file order',
          variant: 'destructive',
        });
        return false;
      }
    }),
    [acceptSavedOrder, getSortableFiles, isClient, queryClient, shoot.id, toast],
  );

  const flushPendingManualOrder = useCallback(() => {
    if (sortSaveTimerRef.current) clearTimeout(sortSaveTimerRef.current);
    if (hasPendingManualOrder.current && latestManualOrder.current) {
      void persistManualOrder(latestManualOrder.current.split(','));
    }
  }, [persistManualOrder]);
  usePendingMediaOrderFlush(flushPendingManualOrder, mediaOrderMounted);

  const previousSortContext = useRef({ scope: sortSelectionScope, desktop: isDesktop, flush: flushPendingManualOrder });
  useEffect(() => {
    const previous = previousSortContext.current;
    const contextChanged = previous.scope !== sortSelectionScope || previous.desktop !== isDesktop;
    previousSortContext.current = { scope: sortSelectionScope, desktop: isDesktop, flush: flushPendingManualOrder };
    if (!contextChanged && (isDesktop || selectedFiles.size > 0 || !isDragMode)) return;
    // Desktop sorting works without a selection. Leaving its lane/breakpoint,
    // or losing the mobile selection, still finishes the current drag session.
    // Use the previous context's writer so a shoot switch saves to that shoot.
    setIsDragMode(false);
    (contextChanged ? previous.flush : flushPendingManualOrder)();
  }, [flushPendingManualOrder, isDesktop, isDragMode, selectedFiles.size, sortSelectionScope]);

  useEffect(() => {
    if (sortOrder !== 'manual' || manualOrder.length === 0) {
      return;
    }

    if (!hasPendingManualOrder.current) {
      return;
    }

    if (sortSaveTimerRef.current) {
      clearTimeout(sortSaveTimerRef.current);
    }

    if (sortSavedResetRef.current) {
      clearTimeout(sortSavedResetRef.current);
    }

    sortSaveTimerRef.current = setTimeout(() => {
      void persistManualOrder(manualOrder);
    }, 250);

    return () => {
      if (sortSaveTimerRef.current) {
        clearTimeout(sortSaveTimerRef.current);
      }
    };
  }, [manualOrder, persistManualOrder, sortOrder]);

  useEffect(() => {
    if (sortSaveStatus !== 'saved') {
      return;
    }

    sortSavedResetRef.current = setTimeout(() => {
      setSortSaveStatus('idle');
    }, 1500);

    return () => {
      if (sortSavedResetRef.current) {
        clearTimeout(sortSavedResetRef.current);
      }
    };
  }, [sortSaveStatus]);

  useEffect(() => () => {
    if (sortSaveTimerRef.current) {
      clearTimeout(sortSaveTimerRef.current);
    }
    if (sortSavedResetRef.current) {
      clearTimeout(sortSavedResetRef.current);
    }
  }, []);

  const changeSortOrder = useCallback(async (nextSortOrder: MediaSortOrder) => {
    const isCurrentContext = () => latestSortSelection.current.scope === sortSelectionScope
      && latestSortSelection.current.desktop === isDesktop && (isDesktop || latestSortSelection.current.count > 0);
    if (!isCurrentContext()) return;
    if (hasPendingManualOrder.current) {
      if (sortSaveTimerRef.current) clearTimeout(sortSaveTimerRef.current);
      if (!await persistManualOrder(manualOrder)) return;
    }
    if (!isCurrentContext()) return;
    // Switching into manual restores the saved arrangement when there is one, so
    // going Manual -> Time -> Manual returns to the arrangement rather than
    // discarding it. With nothing saved the baseline is exactly the order on
    // screen, so choosing Manual on a fresh shoot moves nothing.
    if (nextSortOrder === 'manual' && sortOrder !== 'manual') {
      const sortableFiles = getSortableFiles();
      const nextManualOrder = buildManualBaselineIds(sortableFiles, sortOrder);
      // Entering manual mode should not immediately persist and refresh the parent list.
      // We only want to save after the user actually reorders files.
      setManualOrder(nextManualOrder);
      hasPendingManualOrder.current = false;
    }

    setSortOrderRaw(nextSortOrder);
    // Picking Manual from the menu arms dragging in that one action; picking any
    // other sort disarms it.
    setIsDragMode(nextSortOrder === 'manual');
    // Selections track file IDs, so changing their order keeps the same files
    // selected and leaves the mobile selection-only Save action available.
  }, [getSortableFiles, isDesktop, manualOrder, persistManualOrder, setManualOrder, setSortOrderRaw, sortOrder, sortSelectionScope]);

  /**
   * Turn dragging on or off without leaving manual order.
   *
   * Stopping used to switch back to capture time, which relabelled the control
   * "Sort: Time" while the photos were still in the arrangement the admin had
   * just made - the label contradicted the grid.
   */
  const toggleDragMode = useCallback(async () => {
    const isCurrentContext = () => latestSortSelection.current.scope === sortSelectionScope
      && latestSortSelection.current.desktop === isDesktop && (isDesktop || latestSortSelection.current.count > 0);
    if (sortOrder !== 'manual' || !isCurrentContext()) {
      return;
    }

    const finishReordering = isDragMode || sortSaveStatus === 'error';
    if (finishReordering && hasPendingManualOrder.current) {
      if (sortSaveTimerRef.current) clearTimeout(sortSaveTimerRef.current);
      if (!await persistManualOrder(manualOrder)) return;
    }
    if (!isCurrentContext()) return;
    setIsDragMode(!finishReordering);
  }, [isDesktop, isDragMode, manualOrder, persistManualOrder, sortOrder, sortSaveStatus, sortSelectionScope]);

  const handleManualOrderChange = useCallback(
    (contextFiles: MediaFile[], nextContextOrder: string[], separateExtras = true) => {
      const nextGlobalOrder = mergeMediaContextOrder(manualOrder, getSortableFiles(), contextFiles, nextContextOrder, separateExtras);
      if (!nextGlobalOrder) return;

      hasPendingManualOrder.current = true;
      latestManualOrder.current = nextGlobalOrder.join(',');
      setManualOrder(nextGlobalOrder);
    },
    [getSortableFiles, manualOrder, setManualOrder],
  );

  const renameFiles = useMemo(() => {
    // Unassigned is intentionally shoot-wide, including files outside the active
    // unit. Assigned sibling-unit files are never added to this selection pool.
    // The current query row wins over a local copy when permissions refresh.
    return [...new Map([...rawFiles, ...clientVisibleEditedFiles, ...unassignedFiles]
      .map(file => [String(file.id), file])).values()];
  }, [clientVisibleEditedFiles, rawFiles, unassignedFiles]);
  useEffect(() => {
    if (!viewerOpen || viewerFiles.length === 0) return;
    const nextViewerFiles = viewerFiles.map(file => renameFiles.find(candidate => candidate.id === file.id) ?? file);
    if (nextViewerFiles.some((file, index) => file !== viewerFiles[index])) setViewerFiles(nextViewerFiles);
  }, [renameFiles, setViewerFiles, viewerFiles, viewerOpen]);
  const {
    handleDirectDrop,
    handleTabDragEnter,
    handleTabDragLeave,
    handleTabDragOver,
    handleAiEdit,
    handleDownload,
    handleManualDownload,
    closeDownloadPopup,
    handleEditorDownloadRaw,
    handleGenerateShareLink,
    handleDeleteFiles,
    handleDeleteSingleFile,
    handleReclassify,
    toggleFileHidden, toggleFilesHidden, handleSetHeroImage,
    handleToggleFavorite,
    handleAddComment,
    handleRenameFilename,
    handleBatchRenameFilenames,
    handleDownloadSingleFile,
    downloadingFileIds,
  } = useShootMediaActions({
    shoot,
    role,
    displayTab,
    selectedFiles,
    setSelectedFiles,
    selectedEditingType,
    setShowAiEditDialog,
    setSubmittingAiEdit,
    setDownloading,
    setDownloadPopup,
    setActiveSubTab,
    setDisplayTab,
    rawFiles,
    editedFiles: isClient ? clientVisibleEditedFiles : editedFiles,
    renameFiles,
    setRawFiles,
    setEditedFiles,
    showUploadTab,
    onShootUpdate,
    queryClient,
    toast,
    trackUpload,
    onStageUploadFiles: setStagedDrop,
    dragCounterRef,
    setDragOverTab,
  });
  const normalizedRole = String(role || '').trim().toLowerCase();
  const isSuperadmin = normalizedRole === 'superadmin';
  const isSalesRep = isSalesRepRole(role);
  const canInteractSingleMedia = isClient || isSalesRep || ['admin', 'superadmin', 'editing_manager'].includes(normalizedRole);
  const selectedFilesForRename = useMemo(() => {
    const byId = new Map(renameFiles.map(file => [String(file.id), file]));
    return [...selectedFiles].map(id => byId.get(String(id))).filter((file): file is MediaFile => Boolean(file));
  }, [renameFiles, selectedFiles]);
  const canRenameFilename =
    !isClient &&
    selectedFilesForRename.length === selectedFiles.size &&
    selectedFilesForRename.every(file => file.can_interact !== false) &&
    (
      isAdmin ||
      isSuperadmin ||
      isEditor ||
      isPhotographer ||
      isSalesRep ||
      ['admin', 'superadmin', 'editing_manager', 'editor', 'photographer', 'salesrep', 'sales_rep', 'rep', 'representative'].includes(normalizedRole)
    );
  useShootMediaRailEvents({
    shootId: shoot.id,
    selectedCount: selectedFiles.size,
    canRename: canRenameFilename,
    setShowAiEditDialog,
    setBatchRenameOpen,
  });
  const {
    prompt: postRenamePrompt,
    plan: postRenamePlan,
    onRenameFilename: handleRenameFilenameWithPrompt,
    clearPrompt: clearPostRenamePrompt,
    applySelected: applyPostRenameSelected,
    applyAll: applyPostRenameAll,
  } = usePostRenameBatchPrompt({
    enabled: canRenameFilename,
    selectedFiles: selectedFilesForRename,
    viewFiles: currentDisplayedFiles,
    handleRenameFilename,
    handleBatchRenameFilenames,
  });
  const currentViewerFile = viewerFiles[viewerIndex] ?? null;
  const { allowedInTab: canDownloadSingleMediaInActiveTab, canDownloadFile: canDownloadMediaFileInActiveTab,
    canDownloadViewer: canDownloadViewerSingleMedia, canViewFullSize: canViewFullSizeMedia } = getMediaDownloadPermissions({
    role, presentationRole, isAdmin, isPhotographer, isEditor, isClient, releaseLocked: effectiveClientReleaseLocked,
    displayTab, viewerSourceTab, viewerFile: viewerFiles[viewerIndex],
  });

  const canViewScanStatus =
    isAdmin || ['superadmin', 'editing_manager'].includes(normalizedRole);
  const renderScanStatus = useShootFileScanStatusRenderer({
    shootId: shoot.id,
    canViewScanStatus,
    isSuperadmin,
  });

  const editedSlideshowFiles = useMemo(() => {
    const eligibleFiles = clientVisibleEditedFiles.filter((file) => {
      if (!isPreviewableImage(file) || isVideoFile(file)) {
        return false;
      }

      return Boolean(getMediaViewerImageUrl(file));
    });

    return sortMediaFiles(eligibleFiles, sortOrder, manualOrder);
  }, [clientVisibleEditedFiles, isVideoFile, manualOrder, sortOrder]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    try {
      window.localStorage.setItem(
        `media-grid-order-${shoot.id}`,
        JSON.stringify(editedSlideshowFiles.map((file) => file.id)),
      );
    } catch {
      return;
    }
  }, [editedSlideshowFiles, shoot.id]);

  const canStartSlideshowMedia =
    (isAdmin || isEditor || isPhotographer || (isClient && !effectiveClientReleaseLocked)) &&
    editedSlideshowFiles.length > 1;
  const viewerMatchesEditedSlideshow = useMemo(() => {
    if (!currentViewerFile) {
      return false;
    }

    const currentId = String(currentViewerFile.id || '');
    if (currentId && editedSlideshowFiles.some((file) => String(file.id) === currentId)) {
      return true;
    }

    const currentName = getDisplayMediaFilename(currentViewerFile).trim().toLowerCase();
    if (!currentName) {
      return false;
    }

    return editedSlideshowFiles.some(
      (file) => getDisplayMediaFilename(file).trim().toLowerCase() === currentName,
    );
  }, [currentViewerFile, editedSlideshowFiles]);
  const viewerHasEditedSlideshowContext = viewerSourceTab === 'edited' || viewerMatchesEditedSlideshow;

  const mediaShoot = shoot as ShootMediaTabSource;
  const normalizedShootStatus = String(shoot?.workflowStatus || mediaShoot.status || '').toLowerCase();
  const normalizeClientProgressStatus = (value: string) => {
    const statusKey = String(value || '').toLowerCase();
    const aliases: Record<string, ClientProgressStageKey> = {
      requested: 'requested',
      approved: 'scheduled',
      scheduled: 'scheduled',
      booked: 'scheduled',
      raw_upload_pending: 'scheduled',
      raw_uploaded: 'editing',
      raw_issue: 'editing',
      photos_uploaded: 'editing',
      in_progress: 'editing',
      completed: 'editing',
      uploaded: 'editing',
      editing: 'editing',
      editing_uploaded: 'editing',
      editing_complete: 'editing',
      pending_review: 'editing',
      ready_for_review: 'editing',
      review: 'editing',
      qc: 'editing',
      ready: 'ready',
      delivered: 'ready',
      ready_for_client: 'ready',
      admin_verified: 'ready',
      client_delivered: 'ready',
      workflow_completed: 'ready',
      finalized: 'ready',
    };

    return aliases[statusKey] || 'scheduled';
  };

  const rawMediaCount = Number(
    shoot?.rawPhotoCount ??
      mediaShoot.raw_photo_count ??
      shoot?.mediaSummary?.rawUploaded ??
      rawFiles.length ??
      0,
  );
  const editedMediaCount = Number(
    shoot?.editedPhotoCount ??
      mediaShoot.edited_photo_count ??
      shoot?.mediaSummary?.editedUploaded ??
      clientVisibleEditedFiles.length ??
      0,
  );
  const progressStatus = normalizeClientProgressStatus(normalizedShootStatus);
  const hasUploadedMedia = rawMediaCount > 0 || rawFiles.length > 0;
  const hasEditedMedia = editedMediaCount > 0 || clientVisibleEditedFiles.length > 0;
  const hasReviewSignal = Boolean(shoot?.submittedForReviewAt) || hasEditedMedia;

  const REVIEW_SUBMITTED_STATUSES = ['pending_review', 'ready_for_review', 'qc', 'review', 'ready'];
  const isSubmittedForReview =
    Boolean(shoot?.submittedForReviewAt) ||
    REVIEW_SUBMITTED_STATUSES.some(status => normalizedShootStatus.includes(status));

  // Determine if delete is allowed (before delivered status - admin, photographer, editor can delete)
  // Superadmin can always delete, even after delivery
  const DELIVERED_STATUSES = ['delivered', 'client_delivered', 'workflow_completed', 'finalized'];
  const isDelivered = DELIVERED_STATUSES.some(status => normalizedShootStatus.includes(status));
  const isVideoEditor = canAccessOverviewVideoEmbedsOnShoot(shoot, authUser);
  const canDeleteFile = (file: MediaFile) => canDeleteMediaFile(file, {
    role, isAdmin, isPhotographer, isEditor, isVideoEditor,
    isDelivered, isSubmittedForReview, displayTab,
  });
  const displayFiles = displayTab === 'edited' ? clientVisibleEditedFiles : rawFiles;
  const editorRestrictedToEditedTab = isEditor;
  const canUploadInDisplayTab = showUploadTab && (!editorRestrictedToEditedTab || displayTab === 'edited');
  const canDeleteInDisplayTab = canDeleteMediaSelection(selectedFiles, displayFiles, canDeleteFile);
  const canSelectFile = (file: MediaFile) => (canDownload && canDownloadMediaFileInActiveTab(file)) || canDeleteFile(file) || canManageMediaVisibility(file, presentationRole);
  const canSelectInDisplayTab = displayFiles.some(canSelectFile) || unassignedFiles.some(canSelectFile);
  const activeShootUploads = useMemo(
    () => uploads.filter((upload) => upload.shootId === String(shoot.id) && upload.status === 'uploading'),
    [shoot.id, uploads],
  );
  const isScheduledShoot = normalizedShootStatus === 'scheduled' || normalizedShootStatus === 'booked';
  const hasAnyMedia = rawFiles.length > 0 || editedFiles.length > 0;

  // Determine if shoot is finalized (client can view photos)
  const FINALIZED_STATUSES = ['admin_verified', 'delivered', 'client_delivered', 'ready_for_client', 'workflow_completed', 'finalized'];
  const isShootFinalized = FINALIZED_STATUSES.some(status => normalizedShootStatus.includes(status));

  useEffect(() => {
    if (canSelectInDisplayTab || selectedFiles.size === 0) {
      return;
    }

    setSelectedFiles(new Set());
  }, [canSelectInDisplayTab, selectedFiles.size, setSelectedFiles]);
  
  // Calculate progress for non-finalized shoots (for client progress indicator)
  const clientProgress = useMemo(() => {
    const isAwaitingRequestConfirmation = progressStatus === 'requested';
    const steps = isAwaitingRequestConfirmation
      ? CLIENT_PROGRESS_STEPS
      : CLIENT_PROGRESS_STEPS
          .filter((step) => step.key !== 'requested')
          .map((step) => step.key === 'scheduled' ? { ...step, percent: 10 } : step);

    let stageKey: ClientProgressStageKey = isAwaitingRequestConfirmation ? 'requested' : 'scheduled';

    if (isShootFinalized || progressStatus === 'ready') {
      stageKey = 'ready';
    } else if (progressStatus === 'editing' || hasReviewSignal) {
      stageKey = 'editing';
    } else if (hasUploadedMedia) {
      stageKey = 'editing';
    }

    return {
      ...(steps.find((step) => step.key === stageKey) ?? steps[0]),
      steps,
    };
  }, [
    hasReviewSignal,
    hasUploadedMedia,
    isShootFinalized,
    progressStatus,
  ]);


  const renderMediaGridPane = (
    sourceFiles: MediaFile[],
    emptyTitle: string,
    emptyDescription: string,
    uploadLabel = 'Upload Files',
    separateExtras = true,
    showPhotoRequirements = false,
  ) => {
    const files = filterMediaSearch(sourceFiles, effectiveMediaQuery);
    if (sourceFiles.length > 0 && files.length === 0) {
      return <p role="status" className="p-6 text-sm text-muted-foreground">No filenames match in this media tab.</p>;
    }
    const summaries = <ShootUploadSummaries shootId={shoot.id} unitId={activeUnitId} role={role} isClient={isClient}
      uploadType={displayTab === 'edited' ? 'edited' : 'raw'} requirements={mediaRequirements}
      onUploadMore={canUploadInDisplayTab ? () => setActiveSubTab('upload') : undefined} />;
    if (files.length === 0) {
      return (
        <div className="flex h-full min-h-0 flex-col overflow-y-auto p-2.5">
          {summaries}
          <ShootMediaEmptyState title={emptyTitle} description={canUploadInDisplayTab ? emptyDescription : 'Media will appear here when it is ready.'}
            uploadLabel={uploadLabel} onUpload={canUploadInDisplayTab ? () => setActiveSubTab('upload') : undefined}
            requirements={showPhotoRequirements && canSeeUploadSummaries(role, isClient) && (mediaRequirements.services.length > 0 || mediaRequirements.expected > 0) ? mediaRequirements : undefined} />
        </div>
      );
    }

    const renderGrid = (paneFiles: MediaFile[]) => (
          <MediaGrid
            files={paneFiles}
            shootAddress={shoot.location?.fullAddress || shoot.location?.address}
            onFileClick={(index, sorted, stacks) => openViewerWithSource(index, sorted, displayTab, stacks)}
            selectedFiles={selectedFiles}
            onSelectionChange={toggleSelection}
            onSelectAll={() => {
              if (!canSelectInDisplayTab) {
                return;
              }

              // Scoped to the section that was clicked, so "select all" inside Drone does
              // not sweep up the HDR sets sitting above it.
              const paneIds = paneFiles.filter(canSelectFile).map((f) => f.id);
              const allSelected = paneIds.every((id) => selectedFiles.has(id));
              setSelectedFiles((current) => {
                const next = new Set(current);
                paneIds.forEach((id) => {
                  if (allSelected) {
                    next.delete(id);
                  } else {
                    next.add(id);
                  }
                });
                return next;
              });
            }}
            canSelect={canSelectInDisplayTab}
            canSelectFile={canSelectFile}
            canReorderFile={file => canReorderMediaFile(file, presentationRole)}
            sortOrder={sortOrder}
            manualSortActive={isDragMode}
            manualOrder={manualOrder}
            onManualOrderChange={(nextOrder) => handleManualOrderChange(paneFiles, nextOrder, separateExtras)}
            getImageUrl={getImageUrl}
            getSrcSet={getSrcSet}
            isImage={isPreviewableImage}
            isVideo={isVideoFile}
            viewMode={mediaViewMode}
            isClient={isClient}
            toggleFileHidden={toggleFileHidden}
            canManageVisibility={file => canManageMediaVisibility(file, presentationRole)}
            canSetHero={file => canSetMediaHero(file, presentationRole)}
            onSetHero={handleSetHeroImage}
            separateExtras={separateExtras}
            canInteractSingleMedia={canInteractSingleMedia}
            canInteractWithFile={file => canInteractWithMediaFile(file, presentationRole)}
            canDownloadSingleMedia={canDownloadMediaFileInActiveTab}
            onToggleFavorite={handleToggleFavorite}
            onAddComment={handleAddComment}
            onDownloadSingle={(canDownloadSingleMediaInActiveTab || isClient) ? handleDownloadSingleFile : undefined}
            downloadingFileIds={downloadingFileIds}
            rawStacks={rawStacks}
            renderScanStatus={renderScanStatus}
          />
    );

    return (
      <div className="relative h-full m-0 sm:mx-0 sm:my-2.5 border-0 sm:border rounded-none sm:rounded-lg bg-card">
        <div className={`h-full overflow-y-auto p-1 sm:p-2.5 ${canUploadInDisplayTab ? 'pb-20 sm:pb-2.5' : ''}`}>
          {summaries}
          <MediaServiceSections files={files} shoot={shoot} renderGrid={renderGrid} unifyForManualSort={isDragMode} />
        </div>
        {canUploadInDisplayTab && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center bg-gradient-to-t from-background via-background/90 to-transparent px-3 pb-3 pt-8 sm:hidden">
            <Button
              type="button"
              variant="default"
              size="sm"
              className="pointer-events-auto h-9 px-4 text-xs bg-blue-600 hover:bg-blue-700 text-white rounded-full shadow-lg"
              onClick={() => setActiveSubTab('upload')}
            >
              <Upload className="h-3.5 w-3.5 mr-1.5" />
              Upload More
            </Button>
          </div>
        )}
      </div>
    );
  };

  // Get current files based on active tab
  const currentFiles = activeSubTab === 'uploaded' ? rawFiles : editedFiles;

  const AdminUploadSection = ({
    shoot,
    onUploadComplete,
    onEditedUploadComplete,
    uploadContext,
  }: {
    shoot: ShootData;
    onUploadComplete: () => void;
    onEditedUploadComplete: () => void;
    uploadContext: 'raw' | 'edited';
  }) => {
    if (uploadContext === 'edited') {
      return (
        <div className="space-y-4 flex-1 flex flex-col min-h-0">
          <div className="text-sm text-muted-foreground mb-4">
            Upload final, edited files ready for client delivery. Supported formats: JPG, PNG (photos){shootHasVideoService ? ', MP4 (videos)' : ''}.
          </div>
          <EditedUploadSection
            shoot={shoot}
            onUploadComplete={onEditedUploadComplete}
            isEditor={isEditor}
            editedFiles={editedFiles}
            showInlineProgress={false}
            stagedDrop={stagedDrop?.type === 'edited' ? stagedDrop : undefined}
            onStagedDropConsumed={clearStagedDrop}
          />
        </div>
      );
    }

    return (
      <div className="space-y-4 flex-1 flex flex-col min-h-0">
        <RawUploadSection onStagedDropConsumed={clearStagedDrop} stagedDrop={stagedDrop?.type === 'raw' ? stagedDrop : undefined} shoot={shoot} rawFiles={rawFiles} onUploadComplete={onUploadComplete} showInlineProgress={false} />
      </div>
    );
  };
  // Show "Work in Progress" UI for clients when shoot is not finalized
  if (isClient && !isShootFinalized && !hasClientUnlockedServiceDelivery
    && !getShootDeliveryProgress(shoot).hasReleasedContent && editedFiles.length === 0) {
    return <ClientWorkInProgressPanel clientProgress={clientProgress} />;
  }

  return (
    <>
      {bindContextualSearch && <div hidden><PageSearch
        searchId={`shoot-media:${shoot.id}:${activeUnitId ?? 'property'}:${displayTab}:${displayTab === 'uploaded' ? uploadedMediaTab : editedMediaTab}`}
        scope="shoot-media" scopeLabel={`Shoot #${shoot.id} · ${displayTab === 'uploaded' ? 'Raw' : 'Edited'} media`}
        filters={{ shoot_id: shoot.id, unit_id: activeUnitId ?? '', media: displayTab, category: displayTab === 'uploaded' ? uploadedMediaTab : editedMediaTab }}
        value={mediaQuery} onChange={event => setMediaQuery(event.target.value)}
        searchResults={filterMediaSearch((displayTab === 'uploaded' ? uploadedMediaTab : editedMediaTab) === 'iguide' ? [] : currentDisplayedFiles, effectiveMediaQuery).map(file => ({
          type: 'shoot-media', id: file.id, title: getDisplayMediaFilename(file), destination: window.location.pathname,
          subtitle: file.fileType || file.media_type || 'Media file', metadata: { Filename: getDisplayMediaFilename(file), Type: file.fileType || file.media_type || 'Media file' },
        }))}
        onResultOpen={result => {
          const files = sortMediaFiles(filterMediaSearch(currentDisplayedFiles, effectiveMediaQuery), sortOrder, manualOrder);
          const index = files.findIndex(file => file.id === result.id);
          if (index >= 0) openViewerWithSource(index, files, displayTab);
        }}
      /></div>}
      <ShootDetailsMediaTabView
        activeUnitId={activeUnitId}
        role={role}
        mediaRequirements={mediaRequirements}
        downloadPopup={downloadPopup}
        handleManualDownload={handleManualDownload}
        closeDownloadPopup={closeDownloadPopup}
        activeSubTab={activeSubTab}
        displayTab={displayTab}
        defaultTab={defaultTab}
        isClient={isClient}
        isPhotographer={isPhotographer}
        rawFiles={rawFiles}
        editedFiles={clientVisibleEditedFiles}
        setActiveSubTab={setActiveSubTab}
        setDisplayTab={setDisplayTab}
        mediaViewMode={mediaViewMode}
        toggleMediaViewMode={toggleMediaViewMode}
        isEditor={isEditor}
        isVideoOnlyEditor={isVideoOnlyEditor}
        isPhotoOnlyEditor={isPhotoOnlyEditor}
        sortOrder={sortOrder}
        isDragMode={isDragMode}
        sortSaveStatus={sortSaveStatus}
        changeSortOrder={changeSortOrder}
        toggleDragMode={toggleDragMode}
        activeShootUploads={activeShootUploads}
        showUploadTab={canUploadInDisplayTab}
        selectedFiles={selectedFiles}
        setRequestManagerOpen={setRequestManagerOpen}
        downloading={downloading}
        handleDownload={handleDownload}
        handleDeleteFiles={handleDeleteFiles}
        canBatchRename={canRenameFilename}
        batchRenameEnabled={MEDIA_BATCH_RENAME_API_ENABLED}
        onOpenBatchRename={() => setBatchRenameOpen(true)}
        handleGenerateShareLink={handleGenerateShareLink}
        handleEditorDownloadRaw={handleEditorDownloadRaw}
        canDelete={canDeleteInDisplayTab}
        hasDeletableFiles={displayFiles.some(canDeleteFile)}
        canDownload={canDownload}
        isAdmin={isAdmin}
        handleReclassify={handleReclassify}
        markMenuOptions={markMenuOptions}
        directUploading={directUploading}
        directUploadCompleted={directUploadCompleted}
        directUploadTotal={directUploadTotal}
        directUploadProgress={directUploadProgress}
        dragOverTab={dragOverTab}
        handleTabDragEnter={handleTabDragEnter}
        handleTabDragLeave={handleTabDragLeave}
        handleTabDragOver={handleTabDragOver}
        handleDirectDrop={handleDirectDrop}
        uploadedMediaTab={uploadedMediaTab}
        setUploadedMediaTab={setUploadedMediaTab}
        uploadedPhotos={uploadedPhotos}
        uploadedVideos={uploadedVideos}
        shootHasVideoService={shootHasVideoService}
        iguideUrl={iguideUrl}
        iguideFloorplans={iguideFloorplans.filter(file => !effectiveMediaQuery.trim() || String(file.filename ?? '').toLowerCase().includes(effectiveMediaQuery.trim().toLowerCase()))}
        iguideSync={iguideSync}
        iguideFloorplanOperations={iguideFloorplanOperations}
        uploadedFloorplans={filterMediaSearch(uploadedFloorplans, effectiveMediaQuery)}
        uploadedVirtualStaging={uploadedVirtualStaging}
        uploadedGreenGrass={uploadedGreenGrass}
        uploadedTwilight={uploadedTwilight}
        uploadedDrone={uploadedDrone}
        uploadedExtras={uploadedExtras}
        renderMediaGridPane={renderMediaGridPane}
        stagedDrop={stagedDrop}
        onStagedDropConsumed={clearStagedDrop}
        renderAdminUploadSection={AdminUploadSection}
        shoot={shoot}
        toast={toast}
        queryClient={queryClient}
        unassignedFiles={unassignedFiles}
        onShootUpdate={onShootUpdate}
        clientEditedMediaTabs={clientEditedMediaTabs}
        editedMediaTab={editedMediaTab}
        setEditedMediaTab={setEditedMediaTab}
        editedPhotos={editedPhotos}
        editedVideos={editedVideos}
        editedFloorplans={filterMediaSearch(editedFloorplans, effectiveMediaQuery)}
        editedVirtualStaging={editedVirtualStaging}
        editedGreenGrass={editedGreenGrass}
        editedTwilight={editedTwilight}
        editedDrone={editedDrone}
        editedExtras={editedExtras}
        openViewer={openViewerWithSource}
        toggleSelection={toggleSelection}
        setSelectedFiles={setSelectedFiles}
        manualOrder={manualOrder}
        handleManualOrderChange={handleManualOrderChange}
        getImageUrl={getImageUrl}
        getSrcSet={getSrcSet}
        isPreviewableImage={isPreviewableImage}
        isVideoFile={isVideoFile}
        toggleFileHidden={toggleFileHidden}
        toggleFilesHidden={toggleFilesHidden}
        onSetHero={handleSetHeroImage}
        presentationRole={presentationRole}
      />
      <BatchRenameDialog
        open={batchRenameOpen}
        onOpenChange={setBatchRenameOpen}
        selectedFiles={selectedFilesForRename}
        apiEnabled={MEDIA_BATCH_RENAME_API_ENABLED}
        onSubmit={handleBatchRenameFilenames}
      />
      <PostRenameBatchDialog
        prompt={postRenamePrompt}
        plan={postRenamePlan}
        onOpenChange={(open) => { if (!open) clearPostRenamePrompt(); }}
        onApplySelected={applyPostRenameSelected}
        onApplyAll={applyPostRenameAll}
      />
      <ShootDetailsMediaTabDialogs
        viewerSourceTab={viewerSourceTab}
        stackFileIds={viewerStacks?.get(viewerFiles[viewerIndex]?.id)}
        stacksByFile={viewerStacks}
        viewerOpen={viewerOpen}
        setViewerOpen={setViewerOpen}
        viewerFiles={viewerFiles}
        viewerIndex={viewerIndex}
        setViewerIndex={setViewerIndex}
        setViewerFiles={setViewerFiles}
        getImageUrl={getImageUrl}
        getSrcSet={getSrcSet}
        shoot={shoot}
        isAdmin={isAdmin}
        isClient={isClient}
        canViewFullSize={canViewFullSizeMedia}
        canStartSlideshow={canStartSlideshowMedia && viewerHasEditedSlideshowContext}
        slideshowFiles={viewerHasEditedSlideshowContext ? editedSlideshowFiles : []}
        onShootUpdate={onShootUpdate}
        canInteractSingleMedia={canInteractSingleMedia}
        canDownloadSingleMedia={canDownloadViewerSingleMedia}
        canRenameFilename={canRenameFilename}
        onToggleFavorite={handleToggleFavorite}
        onAddComment={handleAddComment}
        onToggleHidden={toggleFileHidden}
        onDownloadSingle={canDownloadViewerSingleMedia ? handleDownloadSingleFile : undefined}
        onRenameFilename={canRenameFilename ? handleRenameFilenameWithPrompt : undefined}
        onDeleteFile={handleDeleteSingleFile}
        canReclassify={!isClient && (!isEditor || displayTab === 'edited')}
        onReclassify={(fileId, mediaType) => handleReclassify(mediaType, [fileId])}
        downloadingFileIds={downloadingFileIds}
        showAiEditDialog={showAiEditDialog}
        setShowAiEditDialog={setShowAiEditDialog}
        selectedFiles={selectedFiles}
        editingTypes={editingTypes}
        selectedEditingType={selectedEditingType}
        setSelectedEditingType={setSelectedEditingType}
        submittingAiEdit={submittingAiEdit}
        handleAiEdit={handleAiEdit}
        requestManagerOpen={requestManagerOpen}
        setRequestManagerOpen={setRequestManagerOpen}
        isPhotographer={isPhotographer}
        isEditor={isEditor}
        setSelectedFiles={setSelectedFiles}
      />
    </>
  );
}
