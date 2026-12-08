import { Directive, input, signal } from '@angular/core';
import { BrnButton } from '@spartan-ng/brain/button';
import { classes } from '@spartan-ng/helm/utils';
import { cva, type VariantProps } from 'class-variance-authority';
import type { ClassValue } from 'clsx';
import { injectBrnButtonConfig } from './hlm-button.token';

/**
 * The console's buttons (restyled helm): solid ink for the main action, LINE green for connecting LINE, solid red
 * for a confirmed delete, white with a hairline for secondary actions, ghost for actions beside a real button.
 */
export const buttonVariants = cva(
  'inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border-0 text-sm font-medium tracking-tight whitespace-nowrap transition-[background-color,box-shadow,color,transform,filter] duration-150 ease-out select-none active:not-disabled:translate-y-px disabled:cursor-not-allowed disabled:bg-muted disabled:bg-none disabled:text-faint disabled:shadow-hairline-faint disabled:brightness-100 [&_ng-icon]:pointer-events-none disabled:[&_ng-icon]:text-faint',
  {
    variants: {
      variant: {
        default:
          'bg-primary bg-linear-to-b from-primary-top to-primary text-primary-foreground shadow-solid hover:not-disabled:brightness-110 active:not-disabled:shadow-pressed active:not-disabled:brightness-95 [&_ng-icon]:text-current',
        line: 'bg-line-green bg-linear-to-b from-line-green-top to-line-green text-primary-foreground shadow-solid-line hover:not-disabled:brightness-110 active:not-disabled:shadow-pressed active:not-disabled:brightness-95 [&_ng-icon]:text-current',
        destructive:
          'bg-destructive bg-linear-to-b from-destructive-top to-destructive text-primary-foreground shadow-solid-destructive hover:not-disabled:brightness-110 active:not-disabled:shadow-pressed active:not-disabled:brightness-95 [&_ng-icon]:text-current',
        outline:
          'bg-card text-foreground shadow-hairline hover:not-disabled:bg-card-hover hover:not-disabled:shadow-hairline-strong active:not-disabled:shadow-hairline-strong [&_ng-icon]:text-muted-foreground',
        ghost:
          'bg-transparent text-muted-foreground hover:not-disabled:bg-foreground/5 hover:not-disabled:text-foreground active:not-disabled:bg-foreground/10 [&_ng-icon]:text-current',
        'ghost-destructive':
          'bg-transparent text-destructive hover:not-disabled:bg-destructive-soft [&_ng-icon]:text-current',
        link: 'h-auto bg-transparent px-0 py-0.5 text-button-sm text-brand hover:underline hover:underline-offset-4',
      },
      size: {
        default: 'h-9 px-3.5',
        sm: 'h-8 gap-1 px-2.5 text-button-sm',
        icon: 'size-9 p-0',
        'icon-sm': 'size-8 p-0',
        inline: 'h-auto',
      },
    },
    defaultVariants: {
      variant: 'outline',
      size: 'default',
    },
  },
);

export type ButtonVariants = VariantProps<typeof buttonVariants>;

@Directive({
  selector: 'button[hlmBtn], a[hlmBtn]',
  exportAs: 'hlmBtn',
  hostDirectives: [{ directive: BrnButton, inputs: ['disabled'] }],
  host: { 'data-slot': 'button', '[attr.data-size]': 'size()' },
})
export class HlmButton {
  private readonly _config = injectBrnButtonConfig();

  private readonly _additionalClasses = signal<ClassValue>('');

  public readonly variant = input<ButtonVariants['variant']>(this._config.variant);

  public readonly size = input<ButtonVariants['size']>(this._config.size);

  constructor() {
    classes(() => [
      buttonVariants({ variant: this.variant(), size: this.size() }),
      this._additionalClasses(),
    ]);
  }

  setClass(classes: string): void {
    this._additionalClasses.set(classes);
  }
}
