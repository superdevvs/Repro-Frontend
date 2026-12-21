import { ReproAiIcon } from '@/components/icons/ReproAiIcon';
import './photoProcessingAnimation.css';

export function PhotoProcessingAnimation({ label, elapsed }: { label: string; elapsed?: string }) {
  return <div className="photo-processing-animation">
    <div className="photo-processing-badge">
      <div className="photo-processing-emblem" aria-hidden="true">
        <ReproAiIcon state="working" className="photo-processing-robbie" />
      </div>
      <div className="photo-processing-caption">
        <span role="status">{label}</span>
        {elapsed && <small>{elapsed}</small>}
      </div>
    </div>
  </div>;
}
