import { Directive, input } from '@angular/core';
import { classes } from '@spartan-ng/helm/utils';
import { type VariantProps, cva } from 'class-variance-authority';

const badgeVariants = cva(
  'inline-flex w-fit shrink-0 items-center justify-center whitespace-nowrap text-xs [&>ng-icon]:pointer-events-none',
  {
    variants: {
      variant: {
        /** Counts beside a tab: a small pill with tabular figures. */
        count: 'h-5 min-w-5 rounded-full bg-muted px-1.5 text-muted-foreground tabular-nums',
        warning: 'h-5 min-w-5 rounded-full bg-warning-soft px-1.5 text-warning tabular-nums',
        /** A short label beside text, e.g. "ส่งด้วยตนเอง". */
        tag: 'rounded-sm bg-muted px-2 py-px text-muted-foreground',
      },
    },
    defaultVariants: { variant: 'tag' },
  },
);

export type BadgeVariants = VariantProps<typeof badgeVariants>;

@Directive({
  selector: '[hlmBadge],hlm-badge',
  exportAs: 'hlmBadge',
  host: {
    'data-slot': 'badge',
    '[attr.data-variant]': 'variant()',
  },
})
export class HlmBadge {
  public readonly variant = input<BadgeVariants['variant']>('tag');

  constructor() {
    classes(() => badgeVariants({ variant: this.variant() }));
  }
}
