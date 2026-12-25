import { useEffect, useRef, useState } from 'react';
import { type SocialDesign } from './editorModel';
import { drawScene, SceneSources } from './renderScene';

export function IdeaCanvas({
  design,
  index = 0,
  large = false,
}: {
  design: SocialDesign;
  index?: number;
  large?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [error, fail] = useState(false);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !window.IntersectionObserver) return;
    const source = new SceneSources(),
      lifetime = new AbortController();
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        fail(false);
        void drawScene(canvas, source, design, index, 0, lifetime.signal)
          .catch(() => {
            if (!lifetime.signal.aborted) fail(true);
          })
          .finally(() => source.close());
      },
      { rootMargin: '150px' },
    );
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      lifetime.abort();
      source.close();
    };
  }, [design, index]);
  const w = large ? 850 : 480;
  return (
    <>
      <canvas aria-hidden ref={ref} width={w} height={Math.round((w * design.height) / design.width)} />
      {error && <span className="sg-failed">Preview unavailable</span>}
    </>
  );
}
