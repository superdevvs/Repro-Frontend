import { ReproAiIcon } from '@/components/icons/ReproAiIcon';
import './photoProcessingAnimation.css';

function Glint({ className }: { className: string }) {
  return <svg className={className} viewBox="0 0 24 24" focusable="false">
    <path fill="currentColor" d="M12 0c1.2 8 4 10.8 12 12-8 1.2-10.8 4-12 12C10.8 16 8 13.2 0 12 8 10.8 10.8 8 12 0Z" />
  </svg>;
}

export function PhotoProcessingAnimation({ label, elapsed }: { label: string; elapsed?: string }) {
  return <div className="photo-processing-animation">
    <div className="photo-processing-badge">
      <div className="photo-processing-emblem" aria-hidden="true">
        <div className="photo-processing-orbit"><Glint className="photo-processing-comet" /></div>
        <ReproAiIcon className="photo-processing-robbie" useSolid />
        <Glint className="photo-processing-glint glint-a" />
        <Glint className="photo-processing-glint glint-b" />
        <Glint className="photo-processing-glint glint-c" />
      </div>
      <div className="photo-processing-caption">
        <span role="status">{label}</span>
        {elapsed && <small>{elapsed}</small>}
      </div>
    </div>
  </div>;
}
