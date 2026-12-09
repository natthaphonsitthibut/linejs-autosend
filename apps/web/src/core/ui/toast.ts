import { ChangeDetectionStrategy, Component, Injectable, inject, signal } from '@angular/core';
import { NgIcon } from '@ng-icons/core';
import { icons } from '@core/ui/icons';

export interface Toast {
  id: number;
  tone: 'ok' | 'error' | 'info';
  text: string;
}

/** App-wide confirmations. Errors that need action stay inline; toasts report what just happened. */
@Injectable({ providedIn: 'root' })
export class Toasts {
  readonly items = signal<Toast[]>([]);
  private next = 1;
  show(text: string, tone: Toast['tone'] = 'ok') {
    const id = this.next++;
    this.items.update((list) => [...list.slice(-2), { id, tone, text }]);
    if (tone !== 'error')
      setTimeout(() => {
        this.close(id);
      }, 4500);
  }
  close(id: number) {
    this.items.update((list) => list.filter((t) => t.id !== id));
  }
}

@Component({
  selector: 'app-toasts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgIcon],
  viewProviders: [icons],
  template: ` <ol class="toasts" aria-live="polite">
    @for (t of toasts.items(); track t.id) {
      <li class="toast" [attr.data-tone]="t.tone" [attr.role]="t.tone === 'error' ? 'alert' : 'status'">
        <ng-icon
          class="toast-mark"
          [name]="
            t.tone === 'error' ? 'lucideCircleAlert' : t.tone === 'info' ? 'lucideInfo' : 'lucideCircleCheck'
          "
          aria-hidden="true"
        />
        <p>{{ t.text }}</p>
        <button type="button" class="icon" (click)="toasts.close(t.id)" aria-label="ปิดการแจ้งเตือน">
          <ng-icon name="lucideX" aria-hidden="true" />
        </button>
      </li>
    }
  </ol>`,
})
export class ToastHost {
  readonly toasts = inject(Toasts);
}
