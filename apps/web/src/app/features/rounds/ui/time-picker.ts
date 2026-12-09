import {
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { NgIcon } from '@ng-icons/core';
import { BrnPopover } from '@spartan-ng/brain/popover';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmPopoverImports } from '@spartan-ng/helm/popover';
import { icons } from '@core/ui/icons';

const pad = (n: number) => String(n).padStart(2, '0');
const HOURS = Array.from({ length: 24 }, (_, h) => pad(h));
const MINUTES = Array.from({ length: 60 }, (_, m) => pad(m));

/**
 * A 24-hour time picker: a button showing the time opens a panel with an hour column and a minute column.
 * Keyboard: arrows move within a column, Tab moves between columns, Enter/Escape close.
 */
@Component({
  selector: 'app-time-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgIcon, HlmButton, HlmPopoverImports],
  viewProviders: [icons],
  host: { class: 'time-picker' },
  template: `
    <!-- The popover (spartan brain) opens, positions and closes the panel: Escape, outside click, focus back. -->
    <hlm-popover align="start" [sideOffset]="6" [role]="null" (stateChanged)="changed($event)">
      <button
        #trigger
        hlmPopoverTrigger
        class="tp-trigger"
        [attr.aria-label]="label() + ' ' + value() + ' น.'"
        aria-haspopup="dialog"
        [attr.aria-expanded]="open()"
      >
        <span class="tp-value mono">{{ value() }}</span>
        <span class="tp-unit">น.</span>
        <ng-icon class="tp-icon" name="lucideClock" />
      </button>
      <div
        hlmPopoverContent
        *hlmPopoverPortal="let ctx"
        class="tp-panel"
        role="dialog"
        [attr.aria-label]="'เลือก' + label()"
        [style.width.px]="width()"
      >
        <div class="tp-columns">
          @for (col of columns; track col.key) {
            <div class="tp-col">
              <span class="tp-col-label" [id]="'tp-' + col.key">{{ col.title }}</span>
              <div
                class="tp-list"
                role="listbox"
                [attr.aria-labelledby]="'tp-' + col.key"
                tabindex="0"
                [attr.aria-activedescendant]="'tp-' + col.key + '-' + (col.key === 'h' ? hour() : minute())"
                (keydown)="keys($event, col.key)"
              >
                @for (v of col.values; track v) {
                  <div
                    class="tp-option mono"
                    role="option"
                    tabindex="-1"
                    [id]="'tp-' + col.key + '-' + v"
                    [attr.aria-selected]="(col.key === 'h' ? hour() : minute()) === v"
                    (click)="pick(col.key, v)"
                    (keydown.enter)="pick(col.key, v)"
                  >
                    {{ v }}
                  </div>
                }
              </div>
            </div>
          }
        </div>
        <div class="tp-foot">
          <div class="tp-quick" role="group" aria-label="เวลาที่ใช้บ่อย">
            @for (t of quick(); track t) {
              <button
                type="button"
                class="chip-time mono"
                [attr.aria-pressed]="value() === t"
                (click)="value.set(t); close()"
              >
                {{ t }}
              </button>
            }
          </div>
          <button type="button" hlmBtn variant="default" size="sm" (click)="close()">ตกลง</button>
        </div>
      </div>
    </hlm-popover>
  `,
})
export class TimePicker {
  readonly value = model.required<string>();
  readonly label = input('เวลา');
  readonly quick = input<string[]>([]);

  readonly open = signal(false);
  /** The panel is as wide as the field it opens from. */
  readonly width = signal(0);
  readonly hour = computed(() => this.value().slice(0, 2));
  readonly minute = computed(() => this.value().slice(3, 5));
  readonly columns = [
    { key: 'h' as const, title: 'ชั่วโมง', values: HOURS },
    { key: 'm' as const, title: 'นาที', values: MINUTES },
  ];
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly popover = viewChild.required(BrnPopover);

  changed(state: 'open' | 'closed') {
    this.open.set(state === 'open');
    if (state !== 'open') return;
    this.width.set(this.trigger().nativeElement.offsetWidth);
    // Centre the chosen hour and minute inside their own columns (the page does not scroll), hour column focused.
    requestAnimationFrame(() => {
      const panel = document.querySelector('.tp-panel');
      panel?.querySelectorAll<HTMLElement>('.tp-list').forEach((list) => {
        const chosen = list.querySelector<HTMLElement>('[aria-selected=true]');
        if (chosen) list.scrollTop = chosen.offsetTop - list.clientHeight / 2 + chosen.offsetHeight / 2;
      });
      panel?.querySelector<HTMLElement>('.tp-list')?.focus();
    });
  }
  /** Closes the panel; the popover returns focus to the time button. */
  close() {
    this.popover().close();
  }
  pick(col: 'h' | 'm', v: string) {
    this.value.set(col === 'h' ? `${v}:${this.minute()}` : `${this.hour()}:${v}`);
  }
  keys(event: KeyboardEvent, col: 'h' | 'm') {
    const values = col === 'h' ? HOURS : MINUTES;
    const now = values.indexOf(col === 'h' ? this.hour() : this.minute());
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 5, PageUp: -5 }[event.key];
    if (step !== undefined) {
      event.preventDefault();
      const next = values[(now + step + values.length) % values.length];
      if (next !== undefined) this.pick(col, next);
      const list = event.currentTarget as HTMLElement;
      requestAnimationFrame(() =>
        list
          .querySelector<HTMLElement>('[aria-selected=true]')
          ?.scrollIntoView({ block: 'center', behavior: 'smooth' }),
      );
    } else if (event.key === 'Enter') {
      event.preventDefault();
      this.close();
    }
  }
}
