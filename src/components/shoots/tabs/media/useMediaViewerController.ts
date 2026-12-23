import { canInteractWithMediaFile, canManageMediaVisibility, canSetMediaHero, canUseMediaDownload } from './mediaPresentationPermissions';
import { setShootMediaHero } from './shootMediaPresentationActions';
import { useViewerImages } from './useViewerImages';
import { getImpersonatedUserId } from '@/services/api';
import { getMediaViewerDetailRows, getSlideshowMotionVariants } from './mediaViewerPresentation';
import { useAuth } from '@/components/auth/AuthProvider';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { readZoomAnchor, restoreZoomAnchor } from './mediaViewerZoomAnchor';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { useReducedMotion } from 'framer-motion';
import { API_BASE_URL } from '@/config/env';
import { getApiHeaders } from '@/services/api';
import { useToast } from '@/hooks/use-toast';
import type { MediaFile } from '@/hooks/useShootFiles';
import {
  getDisplayMediaFilename,
  getMediaFullSizeImageUrl,
  getMediaVideoUrl,
  getMediaVideoUrlCandidates,
  getMediaViewerImageUrl,
} from './mediaPreviewUtils';
import {
  isImageFile as checkIsImageFile,
  isPreviewableImage as checkIsPreviewableImage,
  isVideoFile as checkIsVideoFile,
} from './mediaViewerFileTypes';
import { isRawFile } from '@/services/rawPreviewService';
import {
  triggerDashboardOverviewRefresh,
  triggerEditingRequestsRefresh,
  triggerShootDetailRefresh,
} from '@/realtime/realtimeRefreshBus';
import { blurActiveElement } from '../../dialogFocusUtils';
import { MEDIA_FILENAME_RENAME_API_ENABLED } from '@/features/media-filename-rename/featureFlag';
import { getMediaFilenameBase } from '@/features/media-filename-rename/filenameValidation';
import {
  MAX_MEDIA_VIEWER_ZOOM,
  SLIDESHOW_INTERVAL_OPTIONS,
  type MediaIssueRequest,
  type MediaViewerProps,
} from './mediaViewerTypes';
import { markMenuOptions, type ReclassifyMediaType } from './shootMediaActionTypes';
export function useMediaViewerController({
  openAiEdits = false,
  sourceTab,
  stackFileIds,
  stacksByFile,
  isOpen,
  onClose,
  files,
  currentIndex,
  onIndexChange,
  getImageUrl,
  getSrcSet: _getSrcSet,
  shoot,
  isAdmin = false,
  isClient = false,
  canViewFullSize = false,
  canStartSlideshow = false,
  canInteractSingleMedia = false,
  canDownloadSingleMedia = false,
  canRenameFilename = false,
  slideshowFiles = [],
  onViewerContextChange,
  onToggleFavorite,
  onAddComment,
  onToggleHidden,
  onDownloadSingle,
  onRenameFilename,
  onDeleteFile,
  canReclassify = false,
  onReclassify,
  downloadingFileIds,
  onShootUpdate,
}: MediaViewerProps) {
  const { role, user } = useAuth();
  const presentationRole = role;
  const { toast } = useToast();
  const prefersReducedMotion = useReducedMotion();
  const isImageFile = (file: MediaFile): boolean => checkIsImageFile(file);
  const isPreviewableImage = (file: MediaFile): boolean => checkIsPreviewableImage(file);
  const isVideoFile = (file: MediaFile): boolean => checkIsVideoFile(file);
  const [zoom, setZoom] = useState(1);
  const viewerScope = `${user?.id ?? 'anonymous'}:${role}:${getImpersonatedUserId() ?? ''}:${shoot?.id ?? ''}:${canViewFullSize}:${isOpen}`;
  const [modeSelection, setModeSelection] = useState<{ scope: string; mode: 'web' | 'full' }>({ scope: viewerScope, mode: 'web' });
  const previewMode = modeSelection.scope === viewerScope ? modeSelection.mode : 'web';
  const setPreviewMode = useCallback((mode: 'web' | 'full') => setModeSelection({ scope: viewerScope, mode }), [viewerScope]);
  const [viewerMode, setViewerMode] = useState<'standard' | 'slideshow'>('standard');
  const [slideshowIndex, setSlideshowIndex] = useState(0);
  const [slideshowDirection, setSlideshowDirection] = useState<1 | -1>(1);
  const [slideshowPaused, setSlideshowPaused] = useState(false);
  const [slideshowIntervalSeconds, setSlideshowIntervalSeconds] = useState<number>(
    SLIDESHOW_INTERVAL_OPTIONS[0],
  );
  const [showSlideshowHint, setShowSlideshowHint] = useState(false);
  const [waitingForNextSlide, setWaitingForNextSlide] = useState(false);
  const [showRequestComposer, setShowRequestComposer] = useState(false);
  const [flagReason, setFlagReason] = useState('');
  const [flagging, setFlagging] = useState(false);
  const activeDownloads = useRef(new Set<string>());
  const [localDownloadingIds, setLocalDownloadingIds] = useState<ReadonlySet<string>>(new Set());
  const handleDownloadSingle = useCallback(async (fileId: string) => {
    const normalizedFileId = String(fileId);
    const file = files.find(item => String(item.id) === normalizedFileId);
    if (file && !canUseMediaDownload(file, presentationRole)) return;
    if (!onDownloadSingle || activeDownloads.current.has(normalizedFileId) || downloadingFileIds?.has(normalizedFileId)) return;
    activeDownloads.current.add(normalizedFileId);
    setLocalDownloadingIds(new Set(activeDownloads.current));
    try {
      await onDownloadSingle(normalizedFileId);
    } finally {
      activeDownloads.current.delete(normalizedFileId);
      setLocalDownloadingIds(new Set(activeDownloads.current));
    }
  }, [downloadingFileIds, onDownloadSingle, files, presentationRole]);
  const activeDownloadingFileIds = new Set([...localDownloadingIds, ...(downloadingFileIds ?? [])]);
  const [commentDraft, setCommentDraft] = useState('');
  const [showRenameComposer, setShowRenameComposer] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
  const [renamingFilename, setRenamingFilename] = useState(false);
  const [deletingFile, setDeletingFile] = useState(false);
  const [showFileDetails, setShowFileDetails] = useState(false);
  const [viewerRequests, setViewerRequests] = useState<MediaIssueRequest[]>([]);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [requestRefreshKey, setRequestRefreshKey] = useState(0);
  const [videoSourceIndex, setVideoSourceIndex] = useState(0);
  const zoomStageRef = useRef<HTMLDivElement | null>(null);
  const viewerStageRef = useRef<HTMLDivElement | null>(null);
  const zoomAnchorRef = useRef<ReturnType<typeof readZoomAnchor>>(null);
  const previousZoomContextRef = useRef('');
  const panStateRef = useRef({
    pointerId: null as number | null,
    startX: 0,
    startY: 0,
    layoutScale: 1,
    scrollLeft: 0,
    scrollTop: 0,
  });
  const [isPanningZoomStage, setIsPanningZoomStage] = useState(false);
  const eligibleSlideshowFiles = slideshowFiles.filter((file) => {
    if (!isPreviewableImage(file) || isVideoFile(file)) {
      return false;
    }
    return Boolean(getMediaViewerImageUrl(file));
  });
  const currentFile = viewerMode === 'slideshow' ? eligibleSlideshowFiles[slideshowIndex] : files[currentIndex];

  useEffect(() => {
    setShowRenameComposer(false);
    setRenameDraft('');
    setRenamingFilename(false);
  }, [currentFile?.id]);
  const fileComments = useMemo(
    () => {
      const comments = Array.isArray(currentFile?.comments)
        ? currentFile.comments.filter((comment) => comment?.comment?.trim())
        : [];
      if (comments.length > 0) {
        return comments;
      }
      const latestSingleComment = currentFile?.latest_comment;
      return latestSingleComment && latestSingleComment.comment?.trim() ? [latestSingleComment] : [];
    },
    [currentFile],
  );
  const relatedRequests = useMemo(
    () => {
      const currentFileId = String(currentFile?.id ?? '');
      if (!currentFileId) {
        return [];
      }
      return viewerRequests
        .filter((request) => {
          const mediaIds = [
            ...(Array.isArray(request.mediaIds) ? request.mediaIds : []),
            request.mediaId,
          ]
            .filter(Boolean)
            .map((value) => String(value));
          return mediaIds.includes(currentFileId);
        })
        .sort((a, b) => {
          const aTime = new Date(a.updatedAt || a.createdAt || 0).getTime();
          const bTime = new Date(b.updatedAt || b.createdAt || 0).getTime();
          return bTime - aTime;
        });
    },
    [currentFile?.id, viewerRequests],
  );
  useEffect(() => {
    setCommentDraft('');
    setShowFileDetails(false);
    setShowRequestComposer(false);
    setFlagReason('');
    setVideoSourceIndex(0);
  }, [currentFile?.id]);
  useEffect(() => { setModeSelection({ scope: viewerScope, mode: 'web' }); }, [viewerScope]);
  useEffect(() => {
    if (!isOpen || !shoot?.id) {
      return;
    }
    let cancelled = false;
    const loadViewerRequests = async () => {
      setRequestsLoading(true);
      try {
        const response = await fetch(`${API_BASE_URL}/api/shoots/${shoot.id}/issues`, {
          method: 'GET',
          headers: getApiHeaders(),
        });
        if (!response.ok) {
          throw new Error('Failed to load image requests');
        }
        const payload = await response.json();
        const nextRequests = Array.isArray(payload?.data)
          ? payload.data
          : Array.isArray(payload)
            ? payload
            : [];
        if (!cancelled) {
          setViewerRequests(nextRequests);
        }
      } catch {
        if (!cancelled) {
          setViewerRequests([]);
        }
      } finally {
        if (!cancelled) {
          setRequestsLoading(false);
        }
      }
    };
    void loadViewerRequests();
    return () => {
      cancelled = true;
    };
  }, [isOpen, requestRefreshKey, shoot?.id]);
  const slideshowStartIndex = useMemo(() => {
    const currentId = String(currentFile?.id || '');
    if (currentId) {
      const matchedById = eligibleSlideshowFiles.findIndex((file) => String(file.id) === currentId);
      if (matchedById >= 0) {
        return matchedById;
      }
    }
    const currentName = currentFile ? getDisplayMediaFilename(currentFile).trim().toLowerCase() : '';
    if (currentName) {
      const matchedByName = eligibleSlideshowFiles.findIndex(
        (file) => getDisplayMediaFilename(file).trim().toLowerCase() === currentName,
      );
      if (matchedByName >= 0) {
        return matchedByName;
      }
    }
    return eligibleSlideshowFiles.length > 0 ? 0 : -1;
  }, [currentFile, eligibleSlideshowFiles]);
  const slideshowCurrentFile =
    viewerMode === 'slideshow' && slideshowIndex >= 0
      ? eligibleSlideshowFiles[slideshowIndex] ?? null
      : null;
  const refreshViewerMetadata = useCallback(() => {
    if (shoot?.id) triggerShootDetailRefresh(shoot.id);
    onShootUpdate?.();
  }, [shoot?.id, onShootUpdate]);
  const viewerImages = useViewerImages(
    viewerMode === 'slideshow' ? eligibleSlideshowFiles : files,
    viewerMode === 'slideshow' ? slideshowIndex : currentIndex,
    previewMode, isOpen, canViewFullSize,
    `${user?.id ?? 'anonymous'}:${role}:${getImpersonatedUserId() ?? ''}:${shoot?.id ?? ''}`,
    refreshViewerMetadata,
  );
  const slideshowCurrentImageUrl = viewerImages.url;
  const nextSlideshowFile = viewerMode === 'slideshow' ? eligibleSlideshowFiles[slideshowIndex + 1] : undefined;
  const nextSlideshowImageUrl = viewerImages.resolve(nextSlideshowFile).url;
  const currentSlideReady = viewerImages.ready;
  const nextSlideReady = viewerImages.resolve(nextSlideshowFile).ready;
  useEffect(() => {
    if (viewerMode === 'slideshow' && viewerImages.error) setSlideshowPaused(true);
  }, [viewerMode, viewerImages.error]);
  useEffect(() => { setZoom(1); }, [currentFile?.id, slideshowCurrentFile?.id]);
  const slideshowAvailable =
    canStartSlideshow &&
    eligibleSlideshowFiles.length > 1 &&
    slideshowStartIndex >= 0 &&
    isPreviewableImage(currentFile);
  const isLastSlideshowSlide =
    viewerMode === 'slideshow' && slideshowIndex >= eligibleSlideshowFiles.length - 1;
  const updateViewerContextForSlideshow = useCallback(
    (nextIndex: number) => {
      onViewerContextChange?.(nextIndex, eligibleSlideshowFiles);
    },
    [eligibleSlideshowFiles, onViewerContextChange],
  );
  const exitSlideshow = useCallback(() => {
    if (viewerMode !== 'slideshow') {
      return;
    }
    if (slideshowCurrentFile) {
      const nextIndex = eligibleSlideshowFiles.findIndex((file) => file.id === slideshowCurrentFile.id);
      if (nextIndex >= 0) {
        updateViewerContextForSlideshow(nextIndex);
      }
    }
    setViewerMode('standard');
    setSlideshowPaused(false);
    setSlideshowIntervalSeconds(SLIDESHOW_INTERVAL_OPTIONS[0]);
    setWaitingForNextSlide(false);
    setShowSlideshowHint(false);
    setZoom(1);
  }, [eligibleSlideshowFiles, slideshowCurrentFile, updateViewerContextForSlideshow, viewerMode]);
  const moveSlideshowToIndex = useCallback(
    (nextIndex: number, direction: 1 | -1) => {
      if (nextIndex < 0 || nextIndex >= eligibleSlideshowFiles.length) {
        return;
      }
      setSlideshowDirection(direction);
      setWaitingForNextSlide(false);
      setSlideshowIndex(nextIndex);
    },
    [eligibleSlideshowFiles.length],
  );
  const handleEnterSlideshow = useCallback(() => {
    if (!slideshowAvailable) {
      return;
    }
    setViewerMode('slideshow');
    setSlideshowIndex(slideshowStartIndex);
    setSlideshowDirection(1);
    setSlideshowPaused(false);
    setSlideshowIntervalSeconds(SLIDESHOW_INTERVAL_OPTIONS[0]);
    setWaitingForNextSlide(false);
    setShowSlideshowHint(true);
    setShowRequestComposer(false);
    setShowFileDetails(true);
    setZoom(1);
  }, [slideshowAvailable, slideshowStartIndex]);
  const handleCycleSlideshowInterval = useCallback(() => {
    setSlideshowIntervalSeconds((current) => {
      const currentIndex = SLIDESHOW_INTERVAL_OPTIONS.indexOf(
        current as (typeof SLIDESHOW_INTERVAL_OPTIONS)[number],
      );
      if (currentIndex < 0) {
        return SLIDESHOW_INTERVAL_OPTIONS[0];
      }
      return SLIDESHOW_INTERVAL_OPTIONS[
        (currentIndex + 1) % SLIDESHOW_INTERVAL_OPTIONS.length
      ];
    });
  }, []);
  useEffect(() => {
    if (!isOpen) {
      setViewerMode('standard');
      setSlideshowPaused(false);
      setSlideshowIntervalSeconds(SLIDESHOW_INTERVAL_OPTIONS[0]);
      setWaitingForNextSlide(false);
      setShowSlideshowHint(false);
      }
  }, [isOpen]);
  useEffect(() => {
    if (viewerMode !== 'slideshow') {
      return;
    }
    const timer = window.setTimeout(() => {
      setShowSlideshowHint(false);
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [viewerMode]);
  useEffect(() => {
    if (viewerMode !== 'slideshow') {
      return;
    }
    setWaitingForNextSlide(false);
  }, [slideshowIndex, viewerMode]);
  useEffect(() => {
    if (!isLastSlideshowSlide) {
      return;
    }
    setSlideshowPaused(true);
    setWaitingForNextSlide(false);
  }, [isLastSlideshowSlide]);
  useEffect(() => {
    if (
      viewerMode !== 'slideshow' ||
      slideshowPaused ||
      !currentSlideReady ||
      viewerImages.error ||
      !slideshowCurrentImageUrl ||
      isLastSlideshowSlide
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      // The next original may exceed the speculative memory budget. Advance to
      // its same-photo preview; its own interval starts only after decoding.
      moveSlideshowToIndex(slideshowIndex + 1, 1);
    }, slideshowIntervalSeconds * 1000);
    return () => window.clearTimeout(timer);
  }, [
    currentSlideReady,
    viewerImages.error,
    isLastSlideshowSlide,
    moveSlideshowToIndex,
    slideshowCurrentImageUrl,
    slideshowIntervalSeconds,
    slideshowIndex,
    slideshowPaused,
    viewerMode,
  ]);
  useEffect(() => {
    if (
      viewerMode !== 'slideshow' ||
      !waitingForNextSlide ||
      !nextSlideReady ||
      isLastSlideshowSlide
    ) {
      return;
    }
    moveSlideshowToIndex(slideshowIndex + 1, 1);
  }, [
    isLastSlideshowSlide,
    moveSlideshowToIndex,
    nextSlideReady,
    slideshowIndex,
    viewerMode,
    waitingForNextSlide,
  ]);
  const handleFlagImage = async () => {
    if (!shoot || !currentFile || !flagReason.trim()) return;
    setFlagging(true);
    try {
      const headers = getApiHeaders();
      // Create an issue linked to this media file
      const res = await fetch(`${API_BASE_URL}/api/shoots/${shoot.id}/issues`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          note: flagReason.trim(),
          mediaId: currentFile.id,
        }),
      });
      if (!res.ok) throw new Error('Failed to create issue');
      toast({
        title: 'Success',
        description: 'Request created successfully. It will appear in the Requests tab.',
      });
      setShowRequestComposer(false);
      setFlagReason('');
      setRequestRefreshKey((current) => current + 1);
      triggerEditingRequestsRefresh();
      triggerDashboardOverviewRefresh();
      triggerShootDetailRefresh(shoot.id);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('shoot-request-created', {
            detail: {
              shootId: String(shoot.id),
              mediaId: String(currentFile.id),
            },
          }),
        );
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to create request for this image',
        variant: 'destructive',
      });
    } finally {
      setFlagging(false);
    }
  };
  const handleSetHeroImage = async () => {
    if (!shoot || !currentFile) {
      return;
    }
    try {
      if (!await setShootMediaHero(shoot.id, currentFile, presentationRole)) return;
      triggerShootDetailRefresh(shoot.id);
      triggerDashboardOverviewRefresh();
      toast({ title: 'Hero Image', description: 'Hero image updated successfully' });
      onShootUpdate?.();
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to set hero image',
        variant: 'destructive',
      });
    }
  };
  const handleStageImageError = viewerImages.fail;
  const changeZoom = useCallback((step: number) => {
    zoomAnchorRef.current = readZoomAnchor(zoomStageRef.current);
    setZoom(prev => Math.min(MAX_MEDIA_VIEWER_ZOOM, Math.max(0.5, prev + step)));
  }, []);
  const handleZoomIn = () => changeZoom(0.25);
  const handleZoomOut = () => changeZoom(-0.25);
  const handleResetZoom = () => {
    setZoom(1);
  };
  const stopZoomPan = useCallback((pointerId?: number | null) => {
    const stage = zoomStageRef.current;
    const activePointerId = pointerId ?? panStateRef.current.pointerId;
    if (stage && typeof activePointerId === 'number' && stage.hasPointerCapture?.(activePointerId)) {
      stage.releasePointerCapture(activePointerId);
    }
    panStateRef.current.pointerId = null;
    setIsPanningZoomStage(false);
  }, []);
  const handleZoomStagePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!isPreviewableImage(currentFile) || zoom <= 1 || event.button !== 0 || panStateRef.current.pointerId !== null) {
        return;
      }
      if (event.target instanceof HTMLElement && event.target.closest('button')) {
        return;
      }
      const stage = zoomStageRef.current;
      if (!stage) {
        return;
      }
      if (stage.scrollWidth <= stage.clientWidth && stage.scrollHeight <= stage.clientHeight) {
        return;
      }
      panStateRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        layoutScale: stage.offsetWidth ? stage.getBoundingClientRect().width / stage.offsetWidth || 1 : 1,
        scrollLeft: stage.scrollLeft,
        scrollTop: stage.scrollTop,
      };
      stage.setPointerCapture?.(event.pointerId);
      setIsPanningZoomStage(true);
      event.preventDefault();
    },
    [currentFile, zoom],
  );
  const handleZoomStagePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (panStateRef.current.pointerId !== event.pointerId) {
        return;
      }
      const stage = zoomStageRef.current;
      if (!stage) {
        return;
      }
      const deltaX = event.clientX - panStateRef.current.startX;
      const deltaY = event.clientY - panStateRef.current.startY;
      stage.scrollLeft = panStateRef.current.scrollLeft - deltaX / panStateRef.current.layoutScale;
      stage.scrollTop = panStateRef.current.scrollTop - deltaY / panStateRef.current.layoutScale;
    },
    [],
  );
  const handleZoomStagePointerUp = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (panStateRef.current.pointerId !== event.pointerId) {
        return;
      }
      stopZoomPan(event.pointerId);
    },
    [stopZoomPan],
  );
  const handlePrevious = () => {
    if (viewerMode === 'slideshow') {
      moveSlideshowToIndex(slideshowIndex - 1, -1);
      return;
    }
    if (currentIndex > 0) {
      onIndexChange(currentIndex - 1);
      setZoom(1); // Reset zoom when navigating
    }
  };
  const handleNext = () => {
    if (viewerMode === 'slideshow') {
      moveSlideshowToIndex(slideshowIndex + 1, 1);
      return;
    }
    if (currentIndex < files.length - 1) {
      onIndexChange(currentIndex + 1);
      setZoom(1); // Reset zoom when navigating
    }
  };
  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || showRenameComposer || showRequestComposer) return;
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable="true"], [role="menu"], [role="menuitem"], [role="tablist"]')) return;
      if (viewerMode === 'slideshow') {
        if (e.key === 'Escape') {
          e.preventDefault();
          exitSlideshow();
        } else if (e.key === 'ArrowLeft' && slideshowIndex > 0) {
          e.preventDefault();
          moveSlideshowToIndex(slideshowIndex - 1, -1);
        } else if (e.key === 'ArrowRight' && slideshowIndex < eligibleSlideshowFiles.length - 1) {
          e.preventDefault();
          moveSlideshowToIndex(slideshowIndex + 1, 1);
        } else if (e.key === ' ' || e.key === 'Spacebar') {
          e.preventDefault();
          if (!isLastSlideshowSlide) {
            setSlideshowPaused((current) => !current);
          }
        }
        return;
      }
      if (e.key === 'ArrowLeft' && currentIndex > 0) {
        onIndexChange(currentIndex - 1);
        setZoom(1);
      } else if (e.key === 'ArrowRight' && currentIndex < files.length - 1) {
        onIndexChange(currentIndex + 1);
        setZoom(1);
      } else if (e.key === 'Escape') {
        onClose();
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        changeZoom(0.25);
      } else if (e.key === '-') {
        e.preventDefault();
        changeZoom(-0.25);
      } else if (e.key === '0') {
        e.preventDefault();
        setZoom(1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    changeZoom,
    currentIndex,
    eligibleSlideshowFiles.length,
    exitSlideshow,
    files.length,
    isLastSlideshowSlide,
    isOpen,
    moveSlideshowToIndex,
    onClose,
    onIndexChange,
    slideshowIndex,
    showRenameComposer,
    showRequestComposer,
    viewerMode,
  ]);
  useLayoutEffect(() => {
    const stage = zoomStageRef.current;
    const zoomContextKey = `${currentFile?.id ?? ''}:${previewMode}`;
    const anchor = previousZoomContextRef.current === zoomContextKey ? zoomAnchorRef.current : null;
    zoomAnchorRef.current = null;
    previousZoomContextRef.current = zoomContextKey;
    if (!stage) {
      return;
    }
    if (panStateRef.current.pointerId !== null) stopZoomPan();
    if (zoom <= 1) {
      stage.scrollTo({ left: 0, top: 0 });
      return;
    }
    restoreZoomAnchor(stage, anchor);
  }, [currentFile?.id, previewMode, stopZoomPan, zoom]);
  // Rename hooks MUST stay above the early return below — calling useCallback
  // only when isOpen/currentFile are set violates Rules of Hooks and crashes lightbox open.
  const renameApiEnabled = MEDIA_FILENAME_RENAME_API_ENABLED;
  const canShowRenameFilename = Boolean(canRenameFilename && onRenameFilename && currentFile?.can_interact !== false);
  const openRenameComposer = useCallback(() => {
    if (!currentFile || !canShowRenameFilename) return;
    setRenameDraft(getMediaFilenameBase(getDisplayMediaFilename(currentFile) || currentFile.filename));
    setShowRenameComposer(true);
  }, [canShowRenameFilename, currentFile]);
  const handleSubmitRename = useCallback(async () => {
    if (!currentFile || !onRenameFilename || !renameApiEnabled || renamingFilename) return;
    const draft = renameDraft.trim();
    if (!draft) return;
    setRenamingFilename(true);
    try {
      const result = await onRenameFilename(currentFile.id, draft);
      if (!result || result.ok) setShowRenameComposer(false);
    } finally {
      setRenamingFilename(false);
    }
  }, [currentFile, onRenameFilename, renameApiEnabled, renameDraft, renamingFilename]);

  const canDeleteCurrentFile = Boolean(onDeleteFile && currentFile?.can_delete === true);
  const handleDeleteCurrentFile = useCallback(async () => {
    if (!currentFile || !onDeleteFile || deletingFile || currentFile.can_delete !== true) return;
    const deletedId = String(currentFile.id);
    const previousIndex = currentIndex;
    setDeletingFile(true);
    try {
      const deleted = await onDeleteFile(deletedId);
      if (!deleted) return;
      const remaining = files.filter((file) => String(file.id) !== deletedId);
      if (remaining.length === 0) {
        onClose();
        return;
      }
      const nextIndex = Math.min(previousIndex, remaining.length - 1);
      onViewerContextChange?.(nextIndex, remaining);
      onIndexChange(nextIndex);
    } finally {
      setDeletingFile(false);
    }
  }, [currentFile, currentIndex, deletingFile, files, onClose, onDeleteFile, onIndexChange, onViewerContextChange]);

  if (!isOpen || !currentFile) return null;
  const previewImageUrl = getMediaViewerImageUrl(currentFile);
  const fullSizeImageUrl = getMediaFullSizeImageUrl(currentFile);
  const isImg = isPreviewableImage(currentFile);
  const isVid = isVideoFile(currentFile);
  const videoUrlCandidates = isVid ? getMediaVideoUrlCandidates(currentFile) : [];
  const videoUrl = videoUrlCandidates[videoSourceIndex] || getMediaVideoUrl(currentFile);
  const fileExt = currentFile?.filename?.split('.')?.pop()?.toUpperCase();
  const displayFilename = getDisplayMediaFilename(currentFile) || currentFile.filename;
  const mediaType = (currentFile.media_type || '').toLowerCase();
  const fullSizeAvailable = Boolean(
    canViewFullSize && !currentFile.uses_watermark &&
      fullSizeImageUrl &&
      previewImageUrl &&
      fullSizeImageUrl !== previewImageUrl,
  );
  const imageUrl = viewerImages.url;
  const imageStatus = viewerImages.error ? 'Image unavailable. Try another photo.' : viewerImages.message || (!viewerImages.ready ? 'Loading photo…' : '');
  const zoomedImageViewportStyle =
    zoom > 1
      ? {
          width: `${zoom * 100}%`,
          height: `${zoom * 100}%`,
        }
      : undefined;
  const canRequestModification = Boolean(shoot) && isImg && (isAdmin || isClient) && canInteractWithMediaFile(currentFile, presentationRole);
  const canSetHero = Boolean(shoot) && canSetMediaHero(currentFile, presentationRole);
  const effectiveToggleHidden = canManageMediaVisibility(currentFile, presentationRole) ? onToggleHidden : undefined;
  const effectiveDownload = canUseMediaDownload(currentFile, presentationRole);
  const canInteractCurrentFile = canInteractWithMediaFile(currentFile, presentationRole);
  // Same gate as grid Mark menu (passed from tab); images only — videos stay unmarked here.
  const canMarkAs = Boolean(canReclassify && onReclassify && shoot && isImg && !isVid && canInteractCurrentFile && ['admin', 'superadmin', 'super_admin', 'editing_manager', 'photographer', 'editor'].includes(String(role)));
  const viewerMarkMenuOptions = markMenuOptions;
  const handleMarkAs = async (nextType: ReclassifyMediaType) => {
    if (!currentFile || !onReclassify || !canMarkAs) return;
    await onReclassify(String(currentFile.id), nextType);
  };
  const detailRows = getMediaViewerDetailRows(currentFile, isClient, fileExt, role);
  const slideshowMotionVariants = getSlideshowMotionVariants(prefersReducedMotion);
  const sidebarActionButtonClassName =
    'h-auto min-h-10 min-w-0 justify-start whitespace-normal break-words !border-white/10 !bg-black/40 px-3 py-2 text-left text-[13px] leading-snug !text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] hover:!border-white/20 hover:!bg-black/55 hover:!text-white focus-visible:ring-white/30 lg:min-h-9 lg:px-2.5 lg:py-1.5 lg:text-[12px] xl:min-h-10 xl:px-3 xl:py-2 xl:text-sm';
  const mobileActionMenuItemClassName =
    'gap-2 rounded-md px-2 py-2 text-sm text-white focus:bg-white/10 focus:text-white';
  const showMobileActionMenu =
    canSetHero ||
    canMarkAs ||
    (canDownloadSingleMedia && Boolean(onDownloadSingle)) ||
    Boolean(effectiveToggleHidden) ||
    canShowRenameFilename ||
    canDeleteCurrentFile ||
    canRequestModification ||
    slideshowAvailable;
  const fitMediaClassName =
    'block h-full max-h-full min-h-0 w-full max-w-full min-w-0 select-none object-contain object-top rounded-none shadow-none md:object-center lg:rounded-xl lg:shadow-2xl';
  return {
    isOpen,
    openAiEdits,
    sourceTab,
    stackFileIds,
    stacksByFile,
    onClose,
    files,
    currentIndex,
    onIndexChange,
    getImageUrl,
    _getSrcSet,
    shoot,
    isAdmin,
    isClient,
    canViewFullSize,
    canStartSlideshow,
    canInteractSingleMedia: canInteractSingleMedia && canInteractCurrentFile,
    canDownloadSingleMedia: canDownloadSingleMedia && effectiveDownload,
    canRenameFilename: canRenameFilename && canInteractCurrentFile,
    canShowRenameFilename,
    canDeleteCurrentFile,
    deletingFile,
    handleDeleteCurrentFile,
    renameApiEnabled,
    slideshowFiles,
    onViewerContextChange,
    onToggleFavorite: canInteractCurrentFile ? onToggleFavorite : undefined,
    onAddComment: canInteractCurrentFile ? onAddComment : undefined,
    onToggleHidden: effectiveToggleHidden,
    onDownloadSingle: effectiveDownload ? onDownloadSingle : undefined,
    onRenameFilename,
    onDeleteFile,
    downloadingFileIds: activeDownloadingFileIds,
    showRenameComposer,
    setShowRenameComposer,
    renameDraft,
    setRenameDraft,
    renamingFilename,
    openRenameComposer,
    handleSubmitRename,
    handleDownloadSingle,
    onShootUpdate,
    toast,
    prefersReducedMotion,
    isImageFile,
    isPreviewableImage,
    isVideoFile,
    zoom,
    setZoom,
    previewMode,
    setPreviewMode,
    handleStageImageError,
    viewerMode,
    setViewerMode,
    slideshowIndex,
    setSlideshowIndex,
    slideshowDirection,
    setSlideshowDirection,
    slideshowPaused,
    setSlideshowPaused,
    slideshowIntervalSeconds,
    setSlideshowIntervalSeconds,
    showSlideshowHint,
    setShowSlideshowHint,
    waitingForNextSlide,
    setWaitingForNextSlide,
    showRequestComposer,
    setShowRequestComposer,
    flagReason,
    setFlagReason,
    flagging,
    setFlagging,
    commentDraft,
    setCommentDraft,
    showFileDetails,
    setShowFileDetails,
    viewerRequests,
    setViewerRequests,
    requestsLoading,
    setRequestsLoading,
    requestRefreshKey,
    setRequestRefreshKey,
    videoSourceIndex,
    setVideoSourceIndex,
    zoomStageRef,
    viewerStageRef,
    previousZoomContextRef,
    panStateRef,
    isPanningZoomStage,
    setIsPanningZoomStage,
    currentFile,
    fileComments,
    relatedRequests,
    eligibleSlideshowFiles,
    slideshowStartIndex,
    slideshowCurrentFile,
    slideshowCurrentImageUrl,
    nextSlideshowFile,
    nextSlideshowImageUrl,
    currentSlideReady,
    nextSlideReady,
    slideshowAvailable,
    isLastSlideshowSlide,
    updateViewerContextForSlideshow,
    exitSlideshow,
    moveSlideshowToIndex,
    handleEnterSlideshow,
    handleCycleSlideshowInterval,
    handleFlagImage,
    handleSetHeroImage,
    handleZoomIn,
    handleZoomOut,
    handleResetZoom,
    stopZoomPan,
    handleZoomStagePointerDown,
    handleZoomStagePointerMove,
    handleZoomStagePointerUp,
    handlePrevious,
    handleNext,
    previewImageUrl,
    fullSizeImageUrl,
    isImg,
    isVid,
    videoUrlCandidates,
    videoUrl,
    fileExt,
    displayFilename,
    mediaType,
    fullSizeAvailable,
    imageUrl,
    imageElement: viewerImages.imageElement,
    imageStatus,
    imageLoading: !viewerImages.error && (viewerImages.loadingFullSize || (!viewerImages.message && !viewerImages.ready)),
    zoomedImageViewportStyle,
    canRequestModification,
    canSetHero,
    canMarkAs,
    viewerMarkMenuOptions,
    handleMarkAs,
    detailRows,
    slideshowMotionVariants,
    sidebarActionButtonClassName,
    mobileActionMenuItemClassName,
    showMobileActionMenu,
    fitMediaClassName,
  };
}
