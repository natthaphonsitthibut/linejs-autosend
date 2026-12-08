import { Directive } from '@angular/core';
import { BrnFieldControlDescribedBy } from '@spartan-ng/brain/field';
import { BrnInput } from '@spartan-ng/brain/input';
import { classes } from '@spartan-ng/helm/utils';

@Directive({
  selector: '[hlmInput]',
  exportAs: 'hlmInput',
  hostDirectives: [
    { directive: BrnInput, inputs: ['id', 'forceInvalid', 'aria-invalid'] },
    { directive: BrnFieldControlDescribedBy, inputs: ['aria-describedby'] },
  ],
  host: { 'data-slot': 'input' },
})
export class HlmInput {
  constructor() {
    classes(
      () =>
        'h-10 py-2 w-full min-w-0 rounded-md border border-input bg-card px-2.5 text-field text-foreground outline-none transition-[border-color,box-shadow] duration-150 ease-out placeholder:text-muted-foreground/80 hover:border-faint focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-brand-soft data-[matches-spartan-invalid=true]:border-destructive disabled:cursor-not-allowed disabled:opacity-50',
    );
  }
}
