import type { ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { MobileCardStack } from './MobileCardStack';

export interface CardPosition {
  position: number;
  labels: string[];
  showHint?: boolean;
}

interface FrameProps {
  children: ReactNode;
  className: string;
  close: (all?: boolean) => void;
  deck?: CardPosition;
  seconds: number;
  paused?: boolean;
  locked?: boolean;
  question?: boolean;
}

// The active card alone owns the focus trap. The back cards are previews,
// never additional dialogs, playing videos, or actionable checkout controls.
export function PromptFrame({ children, className, close, deck, seconds, paused, locked, question }: FrameProps) {
  return (
    <Dialog.Root open onOpenChange={open => { if (!open && !locked) close(Boolean(deck)); }}>
      <Dialog.Portal>
        <Dialog.Overlay className={question && !deck ? 'ci-backdrop' : 'client-prompt-scrim'} />
        <Dialog.Content
          className={deck ? 'mobile-card-dialog' : className}
          {...(question ? { 'aria-describedby': undefined } : {})}
          onOpenAutoFocus={event => {
            event.preventDefault();
            (event.target as HTMLElement).querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
          }}
          onCloseAutoFocus={event => {
            if (deck && document.querySelector('.mobile-card-dialog')) event.preventDefault();
          }}
        >
          {deck ? (
            <MobileCardStack
              key={deck.position}
              {...deck}
              total={deck.labels.length}
              className={className}
              onAdvance={() => close()}
              paused={paused}
              locked={locked}
              seconds={seconds}
            >
              {children}
            </MobileCardStack>
          ) : children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
