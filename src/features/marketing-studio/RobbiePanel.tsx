import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import type { Proposal } from './studioProject';
import css from './RobbiePanel.module.css';

export function RobbiePanel({
  generate,
  context,
  apply,
  initial,
  pending,
}: {
  generate: (brief: string, context: Record<string, unknown>) => Promise<Proposal>;
  context: Record<string, unknown>;
  apply: (proposal: Proposal, style: number) => void;
  initial: string;
  pending: boolean;
}) {
  const [brief, write] = useState(initial);
  const [result, show] = useState<Proposal>();
  const [working, setWorking] = useState(false);
  const [error, fail] = useState('');
  const [variant, choose] = useState(0);
  async function plan() {
    setWorking(true);
    fail('');
    try {
      const next = await generate(brief, context);
      choose(0);
      show(next);
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Try again later.');
    } finally {
      setWorking(false);
    }
  }
  return (
    <div className={css.panel}>
      <label>
        Design brief
        <textarea maxLength={2000} rows={5} value={brief} onChange={(e) => write(e.target.value)} />
      </label>
      <small>
        Robbie uses your brief and design details. Check all property facts and dates before using a
        suggestion.
      </small>
      <button className={css.make} disabled={working || !brief.trim()} onClick={plan}>
        <Sparkles size={15} />
        {working ? 'Designing…' : result ? 'Try another direction' : 'Create with Robbie'}
      </button>
      {error && <p role="alert">{error}</p>}
      {result && (
        <>
          <strong>{result.plan.title}</strong>
          <small>{result.plan.summary}</small>
          <div className={css.variants}>
            {['Editorial', 'Modern', 'Warm'].map((label, i) => (
              <button key={label} aria-pressed={variant === i} onClick={() => choose(i)}>
                <span
                  style={{
                    background: [result.plan.accent, '#102039', '#87432d'][i],
                    fontFamily: i === 1 ? 'Arial' : 'Georgia',
                    fontStyle: i === 2 ? 'italic' : 'normal',
                  }}
                >
                  Aa
                </span>
                {label}
              </button>
            ))}
          </div>
          {result.plan.pages.map((p, i) => (
            <details key={p.id} open={i === 0}>
              <summary>
                {i + 1}. {p.title}
              </summary>
              <small>
                {p.body}
                <br />
                {p.caption}
              </small>
            </details>
          ))}
          <button
            className={css.make}
            disabled={working}
            onClick={() => {
              apply(result, variant);
              show(undefined);
            }}
          >
            Apply editable design
          </button>
          <button onClick={() => show(undefined)}>Discard suggestion</button>
        </>
      )}
      <small>
        {pending
          ? 'New edits are ready. Choose Save or Save draft to review the total.'
          : 'Preview for free. You’ll see the total before you save.'}
      </small>
    </div>
  );
}
