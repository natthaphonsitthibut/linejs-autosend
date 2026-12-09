import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { NgIcon } from '@ng-icons/core';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmInputGroupImports } from '@spartan-ng/helm/input-group';
import type { Group } from '@core/api/api.client';
import { icons } from '@core/ui/icons';

/**
 * Searchable multi-select for LINE groups. The field is spartan's input group; the list stays a hand-built
 * multi-select listbox (aria-selected = picked) because spartan's command marks the highlighted item as selected,
 * which would tell screen readers the wrong groups are chosen.
 * Typing filters; picking toggles a group in or out of the round and
 * keeps the list open so several groups can be picked in one go.
 */
@Component({
  selector: 'app-group-combobox',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgIcon, HlmButton, HlmInputGroupImports],
  viewProviders: [icons],
  host: { class: 'combobox', '(document:pointerdown)': 'outside($event)' },
  template: `
    <div hlmInputGroup [attr.data-open]="open()">
      <span hlmInputGroupAddon><ng-icon name="lucideSearch" /></span>
      <input
        #field
        hlmInputGroupInput
        type="text"
        role="combobox"
        aria-label="ค้นหาและเลือกกลุ่มปลายทาง"
        aria-autocomplete="list"
        aria-controls="cb-list"
        [attr.aria-expanded]="open()"
        [attr.aria-activedescendant]="open() && active() >= 0 ? 'cb-opt-' + active() : null"
        [placeholder]="'ค้นหาและเลือกกลุ่มปลายทาง (' + groups().length + ' กลุ่ม)'"
        [value]="query()"
        (input)="query.set(field.value); active.set(0); open.set(true)"
        (focus)="open.set(true)"
        (click)="open.set(true)"
        (keydown)="keys($event)"
      />
      @if (query()) {
        <span hlmInputGroupAddon align="inline-end">
          <button
            type="button"
            hlmInputGroupButton
            size="icon-sm"
            aria-label="ล้างคำค้นหา"
            (click)="query.set(''); field.focus()"
          >
            <ng-icon name="lucideX" />
          </button>
        </span>
      }
    </div>
    @if (open()) {
      <div class="cb-panel">
        <div class="cb-head">
          <span>{{
            shown().length === groups().length
              ? 'ทั้งหมด ' + groups().length + ' กลุ่ม'
              : 'พบ ' + shown().length + ' กลุ่ม'
          }}</span>
          @if (unpicked().length) {
            <button type="button" hlmBtn variant="link" size="inline" (click)="addMany.emit(unpicked())">
              เลือกทั้งหมดที่แสดง ({{ unpicked().length }})
            </button>
          }
        </div>
        <div id="cb-list" class="cb-list" role="listbox" aria-multiselectable="true" aria-label="กลุ่ม LINE">
          @for (g of shown(); track g.id; let i = $index) {
            <div
              class="cb-option"
              role="option"
              tabindex="-1"
              [id]="'cb-opt-' + i"
              [class.active]="i === active()"
              [attr.aria-selected]="isPicked(g.id)"
              (pointerenter)="active.set(i)"
              (click)="pick.emit(g)"
              (keydown.enter)="pick.emit(g)"
            >
              <span class="cb-check" aria-hidden="true">
                @if (isPicked(g.id)) {
                  <ng-icon name="lucideCheck" />
                }
              </span>
              <span class="cb-name">{{ g.name }}</span>
            </div>
          } @empty {
            <p class="cb-empty">ไม่พบกลุ่มที่ตรงกับ "{{ query() }}"</p>
          }
        </div>
      </div>
    }
  `,
})
export class GroupCombobox {
  readonly groups = input.required<Group[]>();
  readonly picked = input.required<string[]>();
  readonly pick = output<Group>();
  readonly addMany = output<Group[]>();

  readonly query = signal('');
  readonly open = signal(false);
  readonly active = signal(0);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly shown = computed(() => {
    const q = this.query().trim().toLowerCase();
    return q ? this.groups().filter((g) => g.name.toLowerCase().includes(q)) : this.groups();
  });
  readonly unpicked = computed(() => this.shown().filter((g) => !this.picked().includes(g.id)));
  isPicked(id: string) {
    return this.picked().includes(id);
  }

  outside(event: PointerEvent) {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) this.open.set(false);
  }
  keys(event: KeyboardEvent) {
    const count = this.shown().length;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.open.set(true);
      if (!count) return;
      this.active.update((a) => (a + (event.key === 'ArrowDown' ? 1 : -1) + count) % count);
      requestAnimationFrame(() =>
        this.host.nativeElement.querySelector('.cb-option.active')?.scrollIntoView({ block: 'nearest' }),
      );
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const g = this.shown().at(this.active());
      if (this.open() && g) this.pick.emit(g);
    } else if (event.key === 'Escape') {
      if (this.open()) {
        event.stopPropagation();
        this.open.set(false);
      }
    }
  }
}
