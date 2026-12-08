import { Directive, input } from '@angular/core';
import { classes } from '@spartan-ng/helm/utils';
import { cva, type VariantProps } from 'class-variance-authority';

const alertVariants = cva(
  'flex w-full flex-wrap items-center justify-between gap-3 rounded-md px-3.5 py-2.5 text-sm *:[ng-icon]:text-current',
  {
    variants: {
      variant: {
        default: 'bg-muted text-muted-foreground',
        destructive: 'bg-destructive-soft text-destructive',
        warning: 'bg-warning-soft text-warning',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

export type AlertVariants = VariantProps<typeof alertVariants>;

@Directive({
  selector: 'hlm-alert,[hlmAlert]',
  exportAs: 'hlmAlert',
  host: {
    'data-slot': 'alert',
    '[attr.role]': 'role()',
  },
})
export class HlmAlert {
  public readonly variant = input<AlertVariants['variant']>('default');
  /** `alert` interrupts screen readers; pass `status` for a notice that can wait. */
  public readonly role = input<'alert' | 'status'>('alert');

  constructor() {
    classes(() => alertVariants({ variant: this.variant() }));
  }
}
