import { brnClasses, type BrnClassesOptions } from '@spartan-ng/brain/core';
import { type ClassValue, clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * Our theme's extra font sizes and shadows (styles.css @theme), so merging keeps `text-field` beside
 * `text-foreground` instead of treating both as colours.
 */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [{ text: ['button-sm', 'field'] }],
      shadow: [
        {
          shadow: [
            'hairline',
            'hairline-strong',
            'hairline-faint',
            'solid',
            'solid-line',
            'solid-destructive',
            'pressed',
            'inset-line',
            'inset-strong',
            'thumb',
            'card',
            'pop',
          ],
        },
      ],
    },
  },
});

/** Merges class values and resolves Tailwind CSS conflicts (clsx + tailwind-merge). */
export const hlm = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

/**
 * This function dynamically adds and removes classes for a given element without requiring
 * the a class binding (e.g. `[class]="..."`) which may interfere with other class bindings.
 * The classes are merged with `hlm`.
 */
export function classes(
  computed: () => ClassValue[] | string,
  options: Omit<BrnClassesOptions, 'merge'> = {},
) {
  brnClasses(computed, { ...options, merge: hlm });
}
