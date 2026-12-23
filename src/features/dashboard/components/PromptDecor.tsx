import './promptDecor.css';

// The original winter artwork follows Eastern dates. Outside the season
// the same glass illustrations and layout stay in place without the trim.
export function PromptDecor() {
  const now = Date.now();
  const winter = now >= Date.parse('2026-12-23T00:00:00-05:00') &&
    now < Date.parse('2027-01-11T00:00:00-05:00');
  const newYear = now >= Date.parse('2026-12-27T00:00:00-05:00');
  return (
    <div aria-hidden="true" className="client-prompt-art">
      <svg className="client-prompt-wave" viewBox="0 0 500 145" preserveAspectRatio="none" fill="none">
        <path d="M-30 63 C153 -8 268 185 525 22 M-25 47 C100 -1 282 195 510 48" stroke="currentColor" />
      </svg>
      {winter && <>
        <span className="client-prompt-snow" />
        <span className={newYear ? 'client-prompt-trim new-year' : 'client-prompt-trim'} />
      </>}
    </div>
  );
}
