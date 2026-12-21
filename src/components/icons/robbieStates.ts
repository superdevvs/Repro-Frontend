/** Duration in milliseconds for one complete animation cycle. */
export const robbieDurations = {
  ready: 6000,
  listening: 1500,
  thinking: 3000,
  working: 1200,
  blink: 1500,
  wink: 3000,
  curious: 3000,
  surprised: 2000,
  sleepy: 3000,
  worried: 3000,
  happy: 2000,
  done: 3000,
} as const;

export type RobbieState = keyof typeof robbieDurations;
export const robbieStates = Object.keys(robbieDurations) as RobbieState[];

export function defaultMotion(state: RobbieState) {
  return state === 'blink' || state === 'wink' || state === 'surprised' || state === 'done'
    ? 'once'
    : 'loop';
}
