import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  type OnInit,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import type { ScheduleView } from '@core/api/api.client';
import { ConsoleStore } from '@core/state/console.store';
import { RoundForm } from '@features/rounds/round-form';

/**
 * /rounds/new and /rounds/:id/edit. Waits for the rounds to load (a reload lands here first), and goes back to
 * /rounds when the round does not exist.
 */
@Component({
  selector: 'app-round-editor-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoundForm],
  template: `
    @if (store.settings(); as st) {
      @if (!id() || schedule()) {
        <app-round-form
          [schedule]="schedule()"
          [groups]="store.groups()"
          [groupsError]="store.groupsError()"
          [groupsLoading]="store.groupsLoading()"
          [loggedIn]="senderLoggedIn()"
          [accounts]="store.accounts() ?? []"
          (senderChange)="useSender($event)"
          [placeholders]="st.placeholders"
          [defaultMessage]="st.defaultMessage"
          (saved)="saved($event)"
          (closed)="close()"
          (reloadGroups)="store.loadGroups(senderId())"
          (sent)="store.testSent($event)"
        />
      }
    }
  `,
})
export class RoundEditorPage implements OnInit {
  readonly store = inject(ConsoleStore);
  private readonly router = inject(Router);
  /** The round's ID from the path; absent for a new round. */
  readonly id = input<string>();
  readonly schedule = computed(() => {
    const id = Number(this.id());
    return this.id() ? (this.store.schedules()?.find((s) => s.id === id) ?? null) : null;
  });

  /** The account the round sends from while editing (null: the team's first). */
  private readonly sender = signal<number | null | undefined>(undefined);
  readonly senderId = computed(() => {
    const chosen = this.sender() === undefined ? (this.schedule()?.lineAccountId ?? null) : this.sender();
    return chosen ?? this.store.accounts()?.[0]?.id ?? null;
  });
  readonly senderLoggedIn = computed(
    () => this.store.accounts()?.find((a) => a.id === this.senderId())?.loggedIn ?? false,
  );

  constructor() {
    // Outside-world side effect only: leave a path that names no round once the rounds are known.
    effect(() => {
      if (this.id() && this.store.schedules() && !this.schedule()) void this.router.navigate(['/rounds']);
    });
  }
  ngOnInit() {
    // Connected already: fetch the groups now (a later connection fetches them itself).
    this.store.needGroups(this.senderId());
    window.scrollTo({ top: 0 });
  }
  async saved(s: ScheduleView) {
    await this.router.navigate(['/rounds']);
    await this.store.saved(s);
  }
  useSender(id: number | null) {
    this.sender.set(id);
    this.store.needGroups(this.senderId());
  }
  close() {
    void this.router.navigate(['/rounds']);
  }
}
