import { useEffect, useRef, useState } from 'react';
import { ArrowUp, ArrowUpRight, Captions, Clock3, Layers, PanelRightClose, Undo2, X } from 'lucide-react';
import { Mark } from './RobbieMark';
import type { useVideoRobbie } from './useVideoRobbie';
import { useReelBrief } from './reels/reelBriefDraft';
import './videoRobbie.css';

type Reply = { message: string; after: object } | { error: string } | undefined;
type Entry = { request: string; reply: string; after?: object };

type Props = {
  panel: ReturnType<typeof useVideoRobbie>;
  draftKey: string;
  scene: number;
  seconds: number;
  canUndo: boolean;
  count: number;
  state: object;
  pause: () => void;
  edit: (instruction: string) => Reply;
  undo: () => void;
  plan?: (text: string) => void;
  disabled?: boolean;
  caption?: string;
};

export function VideoRobbie({
  panel,
  draftKey,
  scene,
  seconds,
  canUndo,
  count,
  state,
  pause,
  edit,
  undo,
  plan,
  disabled,
  caption,
}: Props) {
  const { visible, docked, id, trigger, close } = panel;
  const [draft, write] = useReelBrief(draftKey);
  const [history, setHistory] = useState<Entry[]>([]);
  const [issue, warn] = useState('');
  const input = useRef<HTMLTextAreaElement>(null);
  const root = useRef<HTMLElement>(null);
  const conversation = useRef<HTMLDivElement>(null);
  const last = history.at(-1);

  useEffect(() => {
    if (!visible) return;
    const node = conversation.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [visible, last, issue]);

  useEffect(() => {
    if (!visible || docked) return;
    input.current?.focus({ preventScroll: true });
    function outside(event: PointerEvent) {
      const target = event.target as Node;
      if (!root.current?.contains(target) && !trigger.current?.contains(target)) close();
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.isComposing) return;
      event.stopPropagation();
      close();
      trigger.current?.focus({ preventScroll: true });
    }
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', escape, true);
    };
  }, [visible, docked, trigger, close]);

  function send(text: string, typed = false) {
    const request = text.trim();
    if (!request || disabled) return;
    pause();
    const result = edit(request);
    if (!result || 'error' in result) {
      warn(
        result && 'error' in result
          ? result.error
          : plan
            ? 'This needs a new shot plan. Open the planner to review it with Robbie.'
            : 'Try one change at a time, like “Make this scene 4 seconds” or “Mute the music”.',
      );
      return;
    }
    warn('');
    setHistory((entries) => [...entries.slice(-9), { request, reply: result.message, after: result.after }]);
    if (typed) write('');
  }

  const examples = [
    { Icon: Captions, text: caption ? 'Move captions to the top' : 'Change the caption to Welcome home' },
    { Icon: Clock3, text: 'Make this scene ' + (seconds === 4 ? 3 : 4) + ' seconds' },
    { Icon: Layers, text: 'Use fade transitions' },
  ];
  const dismiss = () => {
    panel.close();
    trigger.current?.focus({ preventScroll: true });
  };

  return (
    <aside
      id={id}
      ref={root}
      hidden={!visible}
      className="video-robbie"
      data-view={docked ? 'docked' : 'floating'}
      role={docked ? 'complementary' : 'dialog'}
      aria-label="Robbie video editor"
    >
      <header>
        <Mark />
        <strong>Robbie</strong>
        <button type="button" aria-label="Close Robbie" title="Close Robbie" onClick={dismiss}>
          {docked ? <PanelRightClose /> : <X />}
        </button>
      </header>
      <div ref={conversation} className="vr-conversation">
        {!history.length && (
          <div className="vr-start">
            <h3>What would you like to change?</h3>
            <div className="vr-examples">
              {examples.map(({ Icon, text }) => (
                <button type="button" key={text} disabled={disabled} onClick={() => send(text)}>
                  <Icon />
                  {text}
                  <ArrowUpRight />
                </button>
              ))}
            </div>
          </div>
        )}
        <div role="log" aria-label="Edit history">
          {history.map((entry, i) => (
            <div className="vr-entry" key={i}>
              <p>{entry.request}</p>
              <div>
                <Mark />
                <p>{entry.reply}</p>
              </div>
            </div>
          ))}
        </div>
        {canUndo && last?.after === state && (
          <button
            type="button"
            className="vr-undo"
            disabled={disabled}
            aria-label="Undo Robbie edit"
            onClick={() => {
              pause();
              undo();
            }}
          >
            <Undo2 /> Undo change
          </button>
        )}
        {issue && (
          <p role="status" className="vr-issue">
            {issue}
          </p>
        )}
      </div>
      <div className="vr-actions">
        <div className="vr-context">
          <span>
            Scene {scene + 1} of {count}
          </span>
          {plan && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                if (!docked) panel.close();
                plan(draft);
              }}
            >
              Open planner <ArrowUpRight />
            </button>
          )}
        </div>
        <div className="vr-input">
          <textarea
            ref={input}
            aria-label="Edit with Robbie"
            placeholder="Describe an edit…"
            rows={2}
            maxLength={1800}
            disabled={disabled}
            value={draft}
            onFocus={pause}
            onChange={(event) => {
              write(event.target.value);
              warn('');
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                send(draft, true);
              }
            }}
          />
          <button
            type="button"
            disabled={disabled || !draft.trim()}
            aria-label="Send to Robbie"
            title="Send to Robbie"
            onClick={() => send(draft, true)}
          >
            <ArrowUp />
          </button>
        </div>
      </div>
    </aside>
  );
}
