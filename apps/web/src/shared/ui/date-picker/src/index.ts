import { HlmDatePicker } from './lib/hlm-date-picker';
import { HlmDatePickerTrigger } from './lib/hlm-date-picker-trigger';

export * from './lib/hlm-date-picker';
export * from './lib/hlm-date-picker-trigger';
export * from './lib/hlm-date-picker.token';

// Only the single-date picker is kept; range, multi and month-year were generated too and removed unused.
export const HlmDatePickerImports = [HlmDatePicker, HlmDatePickerTrigger] as const;
