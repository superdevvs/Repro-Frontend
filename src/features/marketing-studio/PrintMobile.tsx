import {
  ChevronLeft,
  ChevronDown,
  Ellipsis,
  Layers,
  Maximize2,
  Minimize2,
  Redo2,
  Undo2,
  type LucideIcon,
} from 'lucide-react';
import './PrintMobile.css';

type HeaderProps = {
  format: string;
  name: string;
  onBack: () => void;
  retrySave?: () => void;
  backLabel: string;
  onProject: () => void;
  onExport: () => void;
  editing: boolean;
  onDone: () => void;
};
export function PrintMobileHeader({
  format,
  name,
  onBack,
  retrySave,
  backLabel,
  onProject,
  onExport,
  editing,
  onDone,
}: HeaderProps) {
  return (
    <header className="pm-header">
      <button aria-label={editing ? 'Close panel' : backLabel} onClick={editing ? onDone : onBack}>
        <ChevronLeft size={22} />
      </button>
      {retrySave ? (
        <button className="pm-title ps-retry" aria-label="Retry save" onClick={retrySave}>
          <strong role="alert">Not saved</strong>
          <small>Retry save</small>
        </button>
      ) : (
        <button className="pm-title" aria-label="Project settings" onClick={onProject}>
          <strong>{format}</strong>
          <small>{name || 'Untitled'}</small>
        </button>
      )}
      <button aria-label="Project actions and save" onClick={onProject}>
        <Ellipsis size={21} />
      </button>
      <button className="pm-export" onClick={editing ? onDone : onExport}>
        {editing ? 'Done' : 'Export'}
      </button>
    </header>
  );
}
type ViewProps = {
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  zoom: number;
  scale: (zoom: number) => void;
  expanded: boolean;
  toggle: () => void;
  layers: () => void;
  label: string;
};
export function PrintMobileView({
  undo,
  redo,
  canUndo,
  canRedo,
  zoom,
  scale,
  expanded,
  toggle,
  layers,
  label,
}: ViewProps) {
  return (
    <div className="pm-view" role="group" aria-label="Canvas controls">
      <button aria-label="Undo" disabled={!canUndo} onClick={undo}>
        <Undo2 size={19} />
      </button>
      <button aria-label="Redo" disabled={!canRedo} onClick={redo}>
        <Redo2 size={19} />
      </button>
      <label>
        <select aria-label="Zoom" value={zoom} onChange={(e) => scale(Number(e.target.value))}>
          {[0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3].map((z) => (
            <option key={z} value={z}>
              {z === 1 ? 'Fit' : z * 100 + '%'}
            </option>
          ))}
        </select>
        <ChevronDown size={16} />
      </label>
      <button aria-label={expanded ? 'Show tools' : 'Expand canvas'} aria-pressed={expanded} onClick={toggle}>
        {expanded ? <Minimize2 size={19} /> : <Maximize2 size={19} />}
      </button>
      <button aria-label={label} onClick={layers}>
        <Layers size={19} />
      </button>
    </div>
  );
}
type Tool = [string, LucideIcon, () => void, boolean];
export function PrintMobileTools({ tools }: { tools: Tool[] }) {
  return (
    <nav className="pm-tools" aria-label="Design tools">
      {tools.map(([label, Icon, open, active]) => (
        <button key={label} aria-pressed={active} onClick={open}>
          <Icon size={20} />
          {label}
        </button>
      ))}
    </nav>
  );
}
