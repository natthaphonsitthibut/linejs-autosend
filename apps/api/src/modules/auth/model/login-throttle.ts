/** Wrong passwords allowed for one e-mail within the window before it is locked. */
export const loginThrottle = { failures: 5, windowMs: 15 * 60_000, lockMs: 15 * 60_000 } as const;
export type LoginThrottleRule = typeof loginThrottle;
/** Whole minutes left of a lock, at least 1. */
export const minutesLeft = (until: Date, now: Date) =>
  Math.max(1, Math.ceil((until.getTime() - now.getTime()) / 60_000));
