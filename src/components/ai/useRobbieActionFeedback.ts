import { useEffect, useState } from 'react';
import { robbieDurations } from '@/components/icons/robbieStates';

type Reaction = 'done' | 'worried';
type Feedback = { messageId: string; state: 'working' | Reaction };

/** A live action belongs to this conversation, never to saved message metadata. */
export function useRobbieActionFeedback(sessionId: string | null, active: boolean) {
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  useEffect(() => {
    setFeedback(null);
  }, [sessionId, active]);

  useEffect(() => {
    if (!feedback || feedback.state === 'working') return;
    const reset = () => setFeedback(current => current === feedback ? null : current);
    const timer = window.setTimeout(reset, robbieDurations[feedback.state]);
    document.addEventListener('visibilitychange', reset);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', reset);
    };
  }, [feedback]);

  const beginAction = (messageId: string) => {
    const operation = { messageId, state: 'working' } as const;
    setFeedback(operation);
    return (result?: Reaction) => {
      const next = result && !document.hidden ? { messageId, state: result } : null;
      // A new action, prompt, or conversation supersedes this completion.
      setFeedback(current => current === operation ? next : current);
    };
  };

  return { feedback: active ? feedback : null, beginAction: active ? beginAction : undefined };
}
