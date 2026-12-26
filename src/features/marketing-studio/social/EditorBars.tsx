import type { DragEvent, ReactNode } from 'react';
import { VideoBetaPill } from '@/features/studio-video/VideoBeta';
import { LayerFontPicker } from '../LayerFontPicker';
import type { useLayers } from '../useLayers';
import { clock, seconds } from './sceneTools';
import { samplePhoto } from './templateArt';
import { clamp, isVideoDesign, type EditorProps, type SocialDesign, type SocialMedia } from './editorModel';
import type { Panel } from './EditorControls';
import type { usePlayback } from './editorPlayback';
import {
  ArrowLeft,
  Brush,
  Check,
  Crop,
  Download,
  Ellipsis,
  Film,
  Focus,
  GripVertical,
  ImageOff,
  Images,
  Layers,
  LayoutTemplate,
  LoaderCircle,
  Minus,
  Music2,
  Pause,
  Play,
  Plus,
  Redo2,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Type,
  Undo2,
  Upload,
  Volume2,
  VolumeX,
  Sparkles,
  Shapes,
  Timer,
  Expand,
  AlignLeft,
  AlignCenter,
  AlignRight,
} from 'lucide-react';

type Open = (panel: Panel, insert?: boolean) => void;
type Player = ReturnType<typeof usePlayback>;

export function Thumb({ media }: { media?: SocialMedia }) {
  if (!media) return <Type />;
  if (!media.url) return <ImageOff aria-label="Missing media" />;
  return media.kind === 'image' ? (
    <img draggable={false} src={media.url} alt="" />
  ) : (
    <video src={media.url} poster={media.poster} muted playsInline preload="metadata" aria-hidden="true" />
  );
}

export function MobileActions({
  vertical,
  open,
  close,
  onSave,
  saving,
  blocked,
  pending,
  startDownload,
  generate,
}: Pick<EditorProps, 'onSave' | 'saving' | 'generate'> & {
  vertical: boolean;
  open: Open;
  close: () => void;
  blocked?: boolean;
  pending: boolean;
  startDownload: () => void;
}) {
  const noun = vertical ? 'scene' : 'page';
  return (
    <div className="se-mobile-actions">
      <button
        className="se-blue"
        onClick={() => {
          onSave();
          close();
        }}
      >
        {saving ? 'Saving…' : 'Save'}
      </button>
      <button className="se-blue" disabled={blocked || pending} onClick={startDownload}>
        <Download />
        Download
      </button>
      {pending && (
        <button
          className="se-outline"
          onClick={() => {
            onSave('draft');
            close();
          }}
        >
          Save draft
        </button>
      )}
      {generate && (
        <button className="se-outline" onClick={() => open('Robbie')}>
          <Sparkles /> Robbie
        </button>
      )}
      <button className="se-outline" onClick={() => open('Pages')}>
        <Layers />
        Arrange {noun}s
      </button>
      <button className="se-outline" onClick={() => open('Crop')}>
        <Crop />
        Crop
      </button>
      <button className="se-outline" onClick={() => open('Brand')}>
        <Brush />
        Brand
      </button>
      <button className="se-outline" onClick={() => open('Templates')}>
        <LayoutTemplate />
        Layout
      </button>
      <button className="se-outline" onClick={() => open('Design')}>
        <SlidersHorizontal />
        {vertical ? 'Clip settings' : 'Design'}
      </button>
      {vertical && (
        <button className="se-outline" onClick={() => open('Music')}>
          <Music2 />
          Music
        </button>
      )}
    </div>
  );
}
export function MobileTools({ open, vertical }: { open: Open; vertical: boolean }) {
  return (
    <nav className="se-dock" aria-label="Editor tools">
      <button onClick={() => open('Photos')}>
        <Images />
        Photos
      </button>
      <button onClick={() => open('Text')}>
        <Type />
        Text
      </button>
      <button onClick={() => open('Elements')}>
        <Shapes />
        Elements
      </button>
      <button onClick={() => open('Layers')}>
        <Layers />
        Layers
      </button>
      <button onClick={() => open('Design')}>
        {vertical ? (
          <>
            <Timer />
            Timing
          </>
        ) : (
          <>
            <Expand />
            Resize
          </>
        )}
      </button>
    </nav>
  );
}
export function QuickTools({
  open,
  toolsForScene,
  d,
}: {
  open: Open;
  toolsForScene: ReturnType<typeof useLayers>;
  d: SocialDesign;
}) {
  const activeLayer = toolsForScene.item;
  return (
    <div className="se-quick">
      {activeLayer && !activeLayer.locked && !activeLayer.hidden && activeLayer.text !== undefined ? (
        <>
          <div>
            <strong>{activeLayer.text || 'Text'}</strong>
            <button onClick={() => open('Elements')}>Edit text</button>
          </div>
          <div>
            <LayerFontPicker
              key={activeLayer.id}
              value={activeLayer.font}
              onChange={(font) => toolsForScene.edit(activeLayer.id, { font })}
            />
            <input
              type="number"
              aria-label="Font size in pixels"
              min={Math.ceil(0.002 * d.width)}
              max={Math.floor(0.2 * d.width)}
              key={activeLayer.id + ':' + activeLayer.size}
              defaultValue={Math.round((activeLayer.size ?? 0.05) * d.width)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
              }}
              onBlur={(e) => {
                const size = e.target.value
                  ? clamp(+e.target.value / d.width, 0.002, 0.2)
                  : (activeLayer.size ?? 0.05);
                e.target.value = String(Math.round(size * d.width));
                if (size !== activeLayer.size) toolsForScene.edit(activeLayer.id, { size });
              }}
            />
            <input
              type="color"
              aria-label="Layer color"
              value={activeLayer.color}
              onChange={(e) => toolsForScene.edit(activeLayer.id, { color: e.target.value })}
            />
            <button
              aria-label="Cycle text alignment"
              onClick={() =>
                toolsForScene.edit(activeLayer.id, {
                  align:
                    activeLayer.align === 'left'
                      ? 'center'
                      : activeLayer.align === 'right'
                        ? 'left'
                        : 'right',
                })
              }
            >
              {activeLayer.align === 'left' ? (
                <AlignLeft />
              ) : activeLayer.align === 'right' ? (
                <AlignRight />
              ) : (
                <AlignCenter />
              )}
            </button>
          </div>
        </>
      ) : (
        <>
          <div>
            <strong>{activeLayer?.kind || 'Design'}</strong>
            <button
              onClick={() => open(activeLayer?.locked ? 'Layers' : activeLayer ? 'Elements' : 'Design')}
            >
              Edit {activeLayer ? 'layer' : 'design'}
            </button>
          </div>
          <div>
            <button onClick={() => open('Crop')}>
              <Crop />
              Crop
            </button>
            <button onClick={() => open('Pages')}>
              <Layers />
              Arrange
            </button>
            <button onClick={() => open('Templates')}>
              <LayoutTemplate />
              Layout
            </button>
          </div>
        </>
      )}
    </div>
  );
}
export function EditorHeader({
  d,
  mobile,
  onBack,
  onTitleChange,
  title,
  vertical,
  player,
  status,
  undo,
  canUndo,
  canRedo,
  sheet,
  panel,
  close,
  open,
  blocked,
  onReview,
  startDownload,
  onSave,
  saving,
  pending,
}: Pick<EditorProps, 'onBack' | 'onTitleChange' | 'title' | 'status' | 'onReview' | 'onSave' | 'saving'> & {
  d: SocialDesign;
  mobile: boolean;
  vertical: boolean;
  player: Player;
  undo: (redo?: boolean) => void;
  canUndo: boolean;
  canRedo: boolean;
  sheet: boolean;
  panel: Panel;
  close: () => void;
  open: Open;
  blocked?: boolean;
  startDownload: () => void;
  pending: boolean;
}) {
  return (
    <header className="se-header">
      <button
        className="se-outline se-back"
        onClick={onBack}
        aria-label="Back"
        title="Back to Social Media Studio"
      >
        <ArrowLeft />
        <span className="se-desktop">All designs</span>
      </button>
      <div className="se-title">
        {onTitleChange ? (
          <input
            maxLength={160}
            aria-label="Design title"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
          />
        ) : (
          <strong>{title}</strong>
        )}
        <small>
          {d.format === 'reel'
            ? 'Vertical video'
            : d.format === 'image'
              ? 'Post'
              : d.format[0].toUpperCase() + d.format.slice(1)}
          {isVideoDesign(d) && <VideoBetaPill />}{' '}
          / {d.width} × {d.height} px
          {vertical && ' / ' + seconds(player.duration) + ' sec'}
        </small>
      </div>
      {!mobile && status && (
        <small role="status" className="se-status se-desktop">
          {status.startsWith('Saved') && <Check />}
          {status}
        </small>
      )}
      <div className="se-actions">
        <button aria-label="Undo" onClick={() => undo()} disabled={!canUndo}>
          <Undo2 />
        </button>
        <button aria-label="Redo" onClick={() => undo(true)} disabled={!canRedo}>
          <Redo2 />
        </button>
      </div>
      {mobile ? (
        <>
          <button
            aria-label="More actions"
            aria-expanded={sheet && panel === 'More'}
            onClick={() => (sheet && panel === 'More' ? close() : open('More'))}
          >
            <Ellipsis />
          </button>
          <button
            className="se-primary"
            disabled={blocked}
            onClick={() => {
              player.pause();
              onReview();
            }}
          >
            Review
          </button>
        </>
      ) : (
        <>
          <button
            className="se-outline se-icon"
            aria-label="Download"
            disabled={blocked}
            onClick={startDownload}
          >
            <Download />
          </button>
          <button
            className="se-outline se-save"
            onClick={() => {
              player.pause();
              onSave();
            }}
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
          {pending && (
            <button
              className="se-outline se-draft"
              onClick={() => {
                player.pause();
                onSave('draft');
              }}
            >
              Save draft
            </button>
          )}
          <button
            className="se-primary se-desktop"
            disabled={blocked}
            onClick={() => {
              player.pause();
              onReview();
            }}
          >
            Review {d.format === 'reel' ? 'video' : 'post'}
          </button>
        </>
      )}
    </header>
  );
}
export function SceneList({
  d,
  index,
  add,
  open,
  drop,
  player,
  close,
  upload,
}: {
  d: SocialDesign;
  index: number;
  add: () => void;
  open: Open;
  drop: (e: DragEvent, to: number) => void;
  player: Player;
  close: () => void;
  upload: () => void;
}) {
  const s = d.scenes[index];
  return (
    <aside className="se-list">
      <div className="se-between">
        <h2>Scenes</h2>
        <button
          className="se-outline se-icon"
          aria-label="Insert blank scene"
          disabled={d.scenes.length >= 20}
          onClick={() => add()}
        >
          <Plus />
        </button>
      </div>
      <button className="se-blue" onClick={() => open('Photos', true)}>
        <Images />
        Choose from library
      </button>
      <p>Drag to reorder</p>
      {d.scenes.map((scene, i) => (
        <div
          key={scene.id}
          className="se-scene"
          data-active={i === index}
          draggable
          onDragStart={(e) => e.dataTransfer.setData('application/x-studio-scene', String(i))}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => drop(e, i)}
        >
          <GripVertical />
          <button
            className="se-clip"
            aria-label={'Edit scene ' + (i + 1)}
            onClick={() => {
              player.go(i);
              close();
            }}
          >
            <span>
              <Thumb media={scene.media ?? samplePhoto(scene.art?.sample)} />
            </span>
            <span>
              <strong title={scene.headline || scene.media?.name}>
                {scene.headline ||
                  scene.layers?.filter((l) => l.kind === 'text')[1]?.text ||
                  scene.media?.name ||
                  'Untitled'}
              </strong>
              <small>
                Scene {i + 1} · {seconds(scene.duration)} sec
              </small>
            </span>
          </button>
          <button
            aria-label={'Scene ' + (i + 1) + ' options'}
            onClick={() => {
              player.go(i);
              open('Pages');
            }}
          >
            <Ellipsis />
          </button>
        </div>
      ))}
      <button className="se-outline" disabled={d.scenes.length >= 20 && !!s.media} onClick={upload}>
        <Upload />
        Add photo or video
      </button>
    </aside>
  );
}
export function ZoomTools({ open, zoom, scale }: { open: Open; zoom: number; scale: (n: number) => void }) {
  return (
    <div className="se-tools">
      <button onClick={() => open('Crop')}>
        <Crop />
        Crop
      </button>
      <button onClick={() => open('Design')}>
        <SlidersHorizontal />
        Resize
      </button>
      <button onClick={() => open('Pages')}>
        <Layers />
        Arrange
      </button>
      <button aria-label="Zoom out" disabled={zoom <= 0.5} onClick={() => scale(zoom - 0.25)}>
        <Minus />
      </button>
      <span>{Math.round(zoom * 100)}%</span>
      <button aria-label="Zoom in" disabled={zoom >= 2} onClick={() => scale(zoom + 0.25)}>
        <Plus />
      </button>
      <button aria-label="Fit to screen" onClick={() => scale(1)}>
        <Focus />
      </button>
    </div>
  );
}
export function Playback({
  d,
  index,
  player,
  blocked,
}: {
  d: SocialDesign;
  index: number;
  player: Player;
  blocked?: boolean;
}) {
  return (
    <div className="se-player">
      <button disabled={!index} aria-label="Previous scene" onClick={() => player.go(index - 1)}>
        <SkipBack />
      </button>
      <button
        className="se-play"
        disabled={blocked && !player.playing}
        aria-label={player.playing ? 'Pause' : 'Play'}
        onClick={player.toggle}
      >
        {player.loading ? <LoaderCircle className="se-spinner" /> : player.playing ? <Pause /> : <Play />}
      </button>
      <button
        disabled={index === d.scenes.length - 1}
        aria-label="Next scene"
        onClick={() => player.go(index + 1)}
      >
        <SkipForward />
      </button>
      <span>
        {clock(player.time)} / {clock(player.duration)}
      </span>
      <button aria-label={player.muted ? 'Unmute preview' : 'Mute preview'} onClick={player.toggleMute}>
        {player.muted ? <VolumeX /> : <Volume2 />}
      </button>
    </div>
  );
}
export function Timeline({
  d,
  index,
  open,
  player,
  pages,
  add,
}: {
  d: SocialDesign;
  index: number;
  open: Open;
  player: Player;
  pages: ReactNode;
  add: () => void;
}) {
  const s = d.scenes[index];
  return (
    <div className="se-timeline">
      <div className="se-between">
        <h3>Timeline</h3>
        <button onClick={() => open('Pages')}>
          <Layers />
          Arrange
        </button>
      </div>
      <input
        aria-label="Seek timeline"
        type="range"
        min={0}
        max={player.duration}
        step={0.01}
        value={player.time}
        onChange={(e) => player.seek(+e.target.value)}
      />
      <div className="se-film">
        <Film />
        <div className="se-strip">
          {pages}
          <button aria-label="Add scene" disabled={d.scenes.length >= 20} onClick={() => add()}>
            <Plus />
          </button>
        </div>
      </div>
      <button className="se-track" onClick={() => open('Text')}>
        <Type />
        <span>{s.headline || s.layers?.filter((l) => l.kind === 'text')[1]?.text || 'Add scene title'}</span>
      </button>
      <button className="se-track" onClick={() => open('Music')}>
        <Music2 />
        <span>
          {d.soundtrack === 'pulse' ? 'Evening pulse' : d.soundtrack === 'piano' ? 'Soft piano' : 'Add music'}
        </span>
      </button>
    </div>
  );
}
