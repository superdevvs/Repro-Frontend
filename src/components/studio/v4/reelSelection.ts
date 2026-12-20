// New projects have no workspace capabilities yet. The server supplies maxFrames on load.
export const DEFAULT_REEL_LIMIT = 24;
export const FRAME_SECONDS = 5;
export const reelDuration = (count: number) => Math.max(1, count) * FRAME_SECONDS;
