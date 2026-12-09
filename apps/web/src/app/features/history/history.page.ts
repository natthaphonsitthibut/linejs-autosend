import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NgIcon } from '@ng-icons/core';
import { HlmBadge } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCard } from '@spartan-ng/helm/card';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { type Delivery, formatStamp, sessionEventLabel, statusLabel } from '@core/api/api.client';
import { ConsoleStore } from '@core/state/console.store';
import { TeamStore } from '@core/state/team.store';
import { icons } from '@core/ui/icons';

/** /history: what was sent to each group and how it went, and when the LINE account connected or dropped. */
@Component({
  selector: 'app-history-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgIcon, HlmBadge, HlmButton, HlmCard, HlmSkeleton, HlmTableImports],
  viewProviders: [icons],
  templateUrl: './history.page.html',
})
export class HistoryPage {
  private readonly store = inject(ConsoleStore);
  readonly statusLabel = statusLabel;
  readonly sessionEventLabel = sessionEventLabel;
  readonly formatStamp = formatStamp;

  readonly history = this.store.history;
  readonly sessions = this.store.sessions;
  readonly attention = this.store.attention;
  readonly fresh = this.store.fresh;
  readonly live = this.store.live;
  readonly refreshing = this.store.refreshing;
  readonly loggedIn = this.store.loggedIn;
  readonly loadError = this.store.loadError;
  /** Viewers read the history; sending again and settling deliveries are for owners and editors. */
  readonly canEdit = inject(TeamStore).canEdit;
  readonly confirm = this.store.confirm;
  /** The delivery whose message is shown. */
  readonly opened = signal<number | null>(null);

  refresh() {
    void this.store.refresh();
  }
  resend(d: Delivery) {
    void this.store.resend(d);
  }
  check(d: Delivery, arrived: boolean) {
    void this.store.check(d, arrived);
  }
  asking(kind: 'resend' | 'check', id: number) {
    return this.store.asking(kind, id);
  }
  ask(kind: 'resend' | 'check', id: number) {
    this.store.ask(kind, id);
  }
  toggleOpen(id: number) {
    this.opened.update((o) => (o === id ? null : id));
  }
}
