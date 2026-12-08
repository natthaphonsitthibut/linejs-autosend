import { Directive, input } from '@angular/core';
import { BrnToggle } from '@spartan-ng/brain/toggle';
import { classes } from '@spartan-ng/helm/utils';
import { cva, type VariantProps } from 'class-variance-authority';

/** Day chips: a hairline outline when off, solid indigo when on (aria-pressed). */
export const toggleVariants = cva(
  'inline-flex cursor-pointer items-center justify-center rounded-md text-button-sm whitespace-nowrap text-muted-foreground shadow-inset-line transition-[background-color,color,box-shadow,transform] duration-150 ease-out outline-none select-none hover:shadow-inset-strong active:scale-94 aria-pressed:bg-brand aria-pressed:font-semibold aria-pressed:text-brand-foreground aria-pressed:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: { default: 'bg-card', outline: 'bg-card' },
      size: { default: 'h-9 min-w-9 px-2', sm: 'h-8 min-w-8 px-2', lg: 'h-10 min-w-10 px-2.5' },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export type ToggleVariants = VariantProps<typeof toggleVariants>;

@Directive({
  selector: 'button[hlmToggle]',
  exportAs: 'hlmToggle',
  hostDirectives: [
    {
      directive: BrnToggle,
      inputs: ['id', 'value', 'disabled', 'state', 'aria-label', 'type'],
      outputs: ['stateChange'],
    },
  ],
  host: {
    'data-slot': 'toggle',
  },
})
export class HlmToggle {
  public readonly variant = input<ToggleVariants['variant']>('default');
  public readonly size = input<ToggleVariants['size']>('default');
  constructor() {
    classes(() =>
      toggleVariants({
        variant: this.variant(),
        size: this.size(),
      }),
    );
  }
}
