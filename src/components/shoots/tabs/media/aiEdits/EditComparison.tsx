import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ChevronsLeftRight } from 'lucide-react';
import './editComparison.css';

export function EditComparison({ original, edited, label, width, height, onError }: {
  original: string; edited: string; label: string; width: number | null; height: number | null; onError: () => void;
}) {
  const [position, setPosition] = useState(50);
  const [ratio, setRatio] = useState(width && height ? width / height : 1);
  const slider = useRef<HTMLInputElement>(null);
  useEffect(() => { slider.current?.focus({ preventScroll: true }); }, []);
  const style = { '--ai-compare-split': position + '%', width: 'min(100cqw, ' + (ratio * 100) + 'cqh)', aspectRatio: ratio } as CSSProperties;
  return <div className="ai-comparison">
    <div className="ai-comparison-frame" style={style}>
      <img src={edited} alt={label + ' preview'} onLoad={event => {
        const im = event.currentTarget; if (im.naturalHeight) setRatio(im.naturalWidth / im.naturalHeight);
      }} onError={onError} />
      <div className="ai-comparison-before"><img src={original} alt="Before this edit" onError={onError} /></div>
      <span aria-hidden className="ai-comparison-badge">Before</span>
      <span aria-hidden className="ai-comparison-badge ai-comparison-after">After</span>
      <span aria-hidden className="ai-comparison-divider"><ChevronsLeftRight /></span>
      <input ref={slider} type="range" min={0} max={100} value={position} aria-label="Compare original and edited photo"
        aria-valuetext={position + '% original, ' + (100 - position) + '% edited'}
        onChange={event => setPosition(Number(event.currentTarget.value))}
        onKeyDown={event => {
          if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(event.key)) event.stopPropagation();
        }} />
    </div>
  </div>;
}
