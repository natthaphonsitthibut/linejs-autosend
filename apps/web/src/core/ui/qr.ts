import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Draws the login QR from the module grid the server read off the LINE CLI, with the 4-module quiet zone scanners need. */
@Component({
  selector: 'app-qr',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg
    [attr.viewBox]="box()"
    shape-rendering="crispEdges"
    role="img"
    aria-label="คิวอาร์โค้ดสำหรับเชื่อมต่อบัญชี LINE"
  >
    <rect x="-4" y="-4" [attr.width]="size()" [attr.height]="size()" fill="#fff" />
    <path [attr.d]="path()" fill="#0f1320" />
  </svg>`,
  styles: `
    svg {
      width: 100%;
      height: auto;
      display: block;
      border-radius: 6px;
    }
  `,
})
export class Qr {
  readonly grid = input.required<boolean[][]>();
  readonly size = computed(() => Math.max(this.grid().length, this.grid()[0]?.length ?? 0) + 8);
  readonly box = computed(() => `-4 -4 ${this.size()} ${this.size()}`);
  readonly path = computed(() =>
    this.grid()
      .flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : '')))
      .join(''),
  );
}
