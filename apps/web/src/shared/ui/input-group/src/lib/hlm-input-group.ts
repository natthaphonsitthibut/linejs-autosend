import { Directive } from '@angular/core';
import { classes } from '@spartan-ng/helm/utils';

@Directive({
  selector: '[hlmInputGroup],hlm-input-group',
  exportAs: 'hlmInputGroup',
  host: {
    'data-slot': 'input-group',
    role: 'group',
  },
})
export class HlmInputGroup {
  constructor() {
    classes(
      () =>
        'group/input-group relative flex h-10 w-full min-w-0 items-center rounded-md border border-input bg-card transition-[border-color,box-shadow] duration-150 ease-out outline-none hover:border-faint focus-within:border-ring focus-within:ring-3 focus-within:ring-brand-soft data-[open=true]:border-ring data-[open=true]:ring-3 data-[open=true]:ring-brand-soft',
    );
  }
}
