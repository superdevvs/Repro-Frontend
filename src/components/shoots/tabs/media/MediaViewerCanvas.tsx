import { Check, CheckSquare, ChevronLeft, ChevronRight, FileIcon, Play } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { isRawFile } from '@/services/rawPreviewService';
import VideoThumbnail from '../../VideoThumbnail';
import { getMediaVideoPreviewUrl, getMediaVideoUrl } from './mediaPreviewUtils';
import { MediaViewerPhoto } from './MediaViewerPhoto';
import { MediaViewerZoomControls } from './MediaViewerControls';
import { useViewerSwipe } from './useViewerSwipe';
import type { MediaViewerModel } from './MediaViewerActions';
import './filmstripSelection.css';
import './shortLandscapeViewer.css';

export type FilmstripSelection = {
  active: boolean; selected: ReadonlySet<string>; locked?: boolean; checksLocked?: boolean;
  eligible: (file: MediaViewerModel['currentFile']) => boolean;
  toggle: (id: string) => void; changeMode: () => void;
};

export function MediaViewerCanvas({ model, controlsInHeader = false, reviewing = false, stageOverlay, onVideoDurationChange, selection }: {
  model: MediaViewerModel; controlsInHeader?: boolean; reviewing?: boolean; stageOverlay?: ReactNode; onVideoDurationChange: (seconds: number) => void;
  selection?: FilmstripSelection;
}) {
  const { zoom, zoomStageRef, isPanningZoomStage, handlePrevious, handleNext, currentIndex, files, currentFile,
    isImg, isVid, videoUrl, videoUrlCandidates, setVideoSourceIndex, fitMediaClassName, displayFilename } = model;
  const swipe = useViewerSwipe(!reviewing && zoom <= 1 && isImg, handlePrevious, handleNext);
  const activeThumbnail = useRef<HTMLButtonElement>(null);
  useEffect(() => { activeThumbnail.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); }, [currentIndex]);
  return <section className="media-viewer-canvas" data-controls-in-header={controlsInHeader} aria-label="Media preview">
    <div className="media-viewer-stage-wrap">
      {currentFile.is_hidden && <span className="media-viewer-media-label" data-hidden="true">{currentFile.is_client_hidden ? 'Hidden from client' : 'Hidden image'}</span>}
      <div ref={zoomStageRef} data-enhancement-review={reviewing} {...swipe} className={`media-viewer-stage ${!reviewing && zoom > 1 ? `${isPanningZoomStage ? 'cursor-grabbing' : 'cursor-grab'} touch-none overflow-auto` : 'overflow-hidden touch-pan-y'}`}
        onPointerDown={reviewing ? undefined : model.handleZoomStagePointerDown} onPointerMove={reviewing ? undefined : model.handleZoomStagePointerMove} onPointerUp={model.handleZoomStagePointerUp} onPointerCancel={model.handleZoomStagePointerUp} onLostPointerCapture={() => model.stopZoomPan()}>
        {!reviewing && (isImg ? <MediaViewerPhoto model={model} /> : isVid ? videoUrl ? <video key={`${currentFile.id}-${currentFile.content_version}-${videoUrl}`} src={videoUrl} controls playsInline preload="metadata" className={`${fitMediaClassName} bg-black`}
          onDurationChange={event => onVideoDurationChange(event.currentTarget.duration)}
          onError={() => setVideoSourceIndex(current => Math.min(current + 1, videoUrlCandidates.length - 1))} /> : <div className="media-viewer-unavailable"><FileIcon /><p>Video preview is not available.</p></div> : <div className="media-viewer-unavailable"><FileIcon /><p>{displayFilename}</p></div>)}
        {stageOverlay}
      </div>
      {currentIndex > 0 && <Button variant="ghost" size="icon" className="media-viewer-arrow media-viewer-previous" aria-label="Previous photo" onClick={handlePrevious}><ChevronLeft /></Button>}
      {currentIndex < files.length - 1 && <Button variant="ghost" size="icon" className="media-viewer-arrow media-viewer-next" aria-label="Next photo" onClick={handleNext}><ChevronRight /></Button>}
    </div>
    {!controlsInHeader && <div className="media-viewer-controls" style={reviewing ? { visibility: 'hidden' } : undefined}><MediaViewerZoomControls model={model} inline /></div>}
    <div className="media-viewer-filmstrip" data-selecting={selection?.active || undefined}>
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
