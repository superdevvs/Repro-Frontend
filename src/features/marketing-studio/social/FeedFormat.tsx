import type { FeedKind } from './cinemaCatalog';

// Shared silhouettes for the spotlight, wall and miniature Up next strip.
// Only playable Reels carry a play symbol. A still-only tour gets a film frame.
const glyphs = {
  post: (
    <>
      <rect x="2.5" y="2.5" width="19" height="19" rx="5" />
      <circle cx="8" cy="8.3" r="1.8" fill="currentColor" stroke="none" />
      <path d="m3 17 4-4a1.6 1.6 0 0 1 2.3 0l1.7 1.7 4.2-4.2a1.6 1.6 0 0 1 2.3 0l4 4" />
    </>
  ),
  reel: (
    <>
      <rect x="2.5" y="2.5" width="19" height="19" rx="5" />
      <path d="M3 8h18M7.2 2.6 10.5 8m3.4-5.4L17.2 8" />
      <path d="M10 12.1q0-1.1 1-.6l4.6 2.6q1 .6 0 1.2L11 18q-1 .5-1-.6z" fill="currentColor" stroke="none" />
    </>
  ),
  carousel: (
    <>
      <rect x="2.5" y="2.5" width="15" height="15" rx="4" />
      <path d="M7 21.5h10a4.5 4.5 0 0 0 4.5-4.5V7" />
    </>
  ),
  story: (
    <>
      <circle cx="12" cy="12" r="9.5" strokeDasharray="9 3" />
      <circle cx="12" cy="12" r="5.3" />
    </>
  ),
  preview: (
    <>
      <rect x="2" y="3" width="20" height="18" rx="3" />
      <path d="M6 3v18M18 3v18M2 9h4m-4 6h4m12-6h4m-4 6h4M6 16l4-4 2 2 3-3 3 3" />
    </>
  ),
};

export function FeedFormatIcon({ kind }: { kind: FeedKind }) {
  return (
    <span className="cf-kind" aria-hidden="true">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {glyphs[kind]}
      </svg>
    </span>
  );
}
