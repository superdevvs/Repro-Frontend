import { Check, CheckSquare, ChevronLeft, ChevronRight, FileIcon, Play } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { isRawFile } from '@/services/rawPreviewService';
import VideoThumbnail from '../../VideoThumbnail';
import { getMediaVideoPreviewUrl, getMediaVideoUrl } from './mediaPreviewUtils';
import { MediaViewerPhoto } from './MediaViewerPhoto';
import { PhotoProcessingAnimation } from './PhotoProcessingAnimation';
import { MediaViewerImageStatus } from './MediaViewerImageStatus';
import { canFillPhotoFrame } from './mediaViewerPresentation';
import { MediaViewerZoomControls } from './MediaViewerControls';
import { useViewerSwipe } from './useViewerSwipe';
import type { MediaViewerModel } from './MediaViewerActions';
import './filmstripSelection.css';
import './shortLandscapeViewer.css';
import './mediaViewerPhotoCanvas.css';

export type FilmstripSelection = {
  active: boolean; selected: ReadonlySet<string>; locked?: boolean; checksLocked?: boolean;
  eligible: (file: MediaViewerModel['currentFile']) => boolean;
  toggle: (id: string) => void; changeMode: () => void;
};

export function MediaViewerCanvas({ model, controlsInHeader = false, reviewing = false, processingLabel, processingElapsed, stageOverlay, onVideoDurationChange, selection }: {
  model: MediaViewerModel; controlsInHeader?: boolean; reviewing?: boolean; processingLabel?: string; processingElapsed?: string; stageOverlay?: ReactNode; onVideoDurationChange: (seconds: number) => void;
  selection?: FilmstripSelection;
}) {
  const { zoom, zoomStageRef, isPanningZoomStage, handlePrevious, handleNext, currentIndex, files, currentFile,
    isImg, isVid, videoUrl, videoUrlCandidates, setVideoSourceIndex, fitMediaClassName, displayFilename } = model;
  const swipe = useViewerSwipe(!reviewing && zoom <= 1 && isImg, handlePrevious, handleNext);
  const aspect = (model.imageElement?.naturalWidth || currentFile.width || 3) / (model.imageElement?.naturalHeight || currentFile.height || 2);
  const canvas = useRef<HTMLElement>(null);
  const filmstrip = useRef<HTMLDivElement>(null);
  const inlineControls = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const section = canvas.current;
    const rail = filmstrip.current;
    if (!isImg || !section || !rail) return;
    const controls = inlineControls.current;
    const measure = () => section.style.setProperty('--viewer-rail-height', `${rail.offsetHeight + (controls?.offsetHeight ?? 0)}px`);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(rail);
    if (controls) observer.observe(controls);
    return () => observer.disconnect();
  }, [controlsInHeader, isImg, reviewing]);
  const activeThumbnail = useRef<HTMLButtonElement>(null);
  useEffect(() => { activeThumbnail.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); }, [currentIndex]);
  return <section ref={canvas} className="media-viewer-canvas" data-controls-in-header={controlsInHeader} data-photo-canvas={isImg || undefined}
    data-fill-landscape={(isImg && canFillPhotoFrame(aspect)) || undefined} aria-label="Media preview">
    <div className="media-viewer-stage-wrap">
      {currentFile.is_hidden && <span className="media-viewer-media-label" data-hidden="true">{currentFile.is_client_hidden ? 'Hidden from client' : 'Hidden image'}</span>}
      <div ref={model.viewerStageRef} data-enhancement-review={reviewing} data-processing-photo={isImg && Boolean(processingLabel) || undefined} {...swipe} className="media-viewer-stage overflow-hidden">
        {isImg && <div ref={zoomStageRef} aria-hidden={reviewing || undefined}
          className={`media-viewer-photo-scroller ${zoom > 1 ? `${isPanningZoomStage ? 'cursor-grabbing' : 'cursor-grab'} touch-none overflow-auto` : 'overflow-hidden touch-pan-y'}`}
          onPointerDown={model.handleZoomStagePointerDown} onPointerMove={model.handleZoomStagePointerMove} onPointerUp={model.handleZoomStagePointerUp}
          onPointerCancel={model.handleZoomStagePointerUp} onLostPointerCapture={event => {
            if (event.target === event.currentTarget) model.handleZoomStagePointerUp(event);
          }}>
          <MediaViewerPhoto model={model} aspect={aspect} />
        </div>}
        {!reviewing && (isImg ? <MediaViewerImageStatus message={model.imageStatus} loading={model.imageLoading} /> : isVid ? videoUrl ? <video key={`${currentFile.id}-${currentFile.content_version}-${videoUrl}`} src={videoUrl} controls playsInline preload="metadata" className={`${fitMediaClassName} bg-black`}
          onDurationChange={event => onVideoDurationChange(event.currentTarget.duration)}
          onError={() => setVideoSourceIndex(current => Math.min(current + 1, videoUrlCandidates.length - 1))} /> : <div className="media-viewer-unavailable"><FileIcon /><p>Video preview is not available.</p></div> : <div className="media-viewer-unavailable"><FileIcon /><p>{displayFilename}</p></div>)}
        {stageOverlay}
        {isImg && processingLabel && <PhotoProcessingAnimation label={processingLabel} elapsed={processingElapsed} />}
      </div>
      {currentIndex > 0 && <Button variant="ghost" size="icon" className="media-viewer-arrow media-viewer-previous" aria-label="Previous photo" onClick={handlePrevious}><ChevronLeft /></Button>}
      {currentIndex < files.length - 1 && <Button variant="ghost" size="icon" className="media-viewer-arrow media-viewer-next" aria-label="Next photo" onClick={handleNext}><ChevronRight /></Button>}
    </div>
    {!controlsInHeader && <div ref={inlineControls} className="media-viewer-controls" style={reviewing ? { display: 'none' } : undefined}><MediaViewerZoomControls model={model} inline /></div>}
    <div ref={filmstrip} className="media-viewer-filmstrip" data-selecting={selection?.active || undefined}>
      <div className="media-viewer-filmstrip-title" data-selectable={Boolean(selection)}>
        <span aria-live="polite" aria-atomic="true">{selection?.active ? selection.selected.size + ' selected' : 'All media'}</span>
        {selection ? <button className="media-viewer-selection-mode" type="button" aria-pressed={selection.active} disabled={selection.locked} onClick={selection.changeMode}>
          <CheckSquare aria-hidden />{selection.active ? 'Exit selection' : 'Select'}</button> : <span>{currentIndex + 1} / {files.length}</span>}
      </div>
      <div className="media-viewer-thumbnails" role="group" aria-label="Choose media">
        {files.map((file, index) => {
          const imageUrl = model.getImageUrl(file, 'thumb');
          const isVideo = model.isVideoFile(file);
          const videoThumbUrl = isVideo ? getMediaVideoUrl(file) || getMediaVideoPreviewUrl(file) : '';
          const hasThumb = isRawFile(file.filename) ? Boolean(file.thumbnail_path || file.web_path) : Boolean(imageUrl && (model.isImageFile(file) || isVideo));
          return <div key={file.id} className="media-viewer-thumbnail-slot">
            <button type="button" className="media-viewer-thumbnail-open" aria-label={'View ' + file.filename}
              aria-current={index === currentIndex ? 'true' : undefined} ref={index === currentIndex ? activeThumbnail : undefined}
              onClick={() => { model.onIndexChange(index); model.setZoom(1); }}>
              {hasThumb && imageUrl ? <img src={imageUrl} loading="lazy" decoding="async" alt="" onError={event => { event.currentTarget.style.visibility = 'hidden'; }} /> : isVideo && videoThumbUrl ? <VideoThumbnail src={videoThumbUrl} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <FileIcon className="h-5 w-5 text-white/45" />}
              {isVideo && <Play className="absolute h-4 w-4 fill-white text-white drop-shadow-lg" />}
              <span>{String(index + 1).padStart(2, '0')}</span>
            </button>
            {selection?.active && selection.eligible(file) && <button type="button" className="media-viewer-thumbnail-check"
              aria-label={'Select ' + file.filename} aria-pressed={selection.selected.has(file.id)} disabled={selection.locked || selection.checksLocked}
              onClick={() => selection.toggle(file.id)}>
              <i className="media-viewer-selection-indicator" aria-hidden>{selection.selected.has(file.id) && <Check />}</i>
            </button>}
          </div>;
        })}
      </div>
    </div>
  </section>;
}
