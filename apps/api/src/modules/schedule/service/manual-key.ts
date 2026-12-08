/** Run key for a send outside the schedule: unique per click, so it never collides with a scheduled occurrence. */
export const manualKey = (prefix: string) =>
  `m-${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
