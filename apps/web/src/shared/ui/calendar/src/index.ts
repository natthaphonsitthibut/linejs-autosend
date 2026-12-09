import { HlmCalendar } from './lib/hlm-calendar';

export * from './lib/hlm-calendar';

// Only the single-date calendar is kept (see date-picker).
export const HlmCalendarImports = [HlmCalendar] as const;
