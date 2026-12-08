import { Directive } from '@angular/core';
import { BrnFieldControlDescribedBy } from '@spartan-ng/brain/field';
import { BrnTextarea } from '@spartan-ng/brain/textarea';
import { classes } from '@spartan-ng/helm/utils';

@Directive({
  selector: '[hlmTextarea]',
  exportAs: 'hlmTextarea',
  hostDirectives: [
    { directive: BrnTextarea, inputs: ['id', 'forceInvalid', 'aria-invalid'] },
    { directive: BrnFieldControlDescribedBy, inputs: ['aria-describedby'] },
  ],
  host: { 'data-slot': 'textarea' },
})
export class HlmTextarea {
  constructor() {
    classes(
      () =>
        'min-h-40 resize-y py-2 leading-relaxed w-full min-w-0 rounded-md border border-input bg-card px-2.5 text-field text-foreground outline-none transition-[border-color,box-shadow] duration-150 ease-out placeholder:text-muted-foreground/80 hover:border-faint focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-brand-soft data-[matches-spartan-invalid=true]:border-destructive disabled:cursor-not-allowed disabled:opacity-50',
    );
  }
}
