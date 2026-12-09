import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NgIcon } from '@ng-icons/core';
import { HlmBadge } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCard } from '@spartan-ng/helm/card';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { HlmSwitch } from '@spartan-ng/helm/switch';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { daysLabel, formatDate, formatWhen, type ScheduleView, week } from '@core/api/api.client';
import { ConsoleStore } from '@core/state/console.store';
import { TeamStore } from '@core/state/team.store';
import { icons } from '@core/ui/icons';

/** /rounds: every round with its days, next run and switch; send now, edit or delete one. */
@Component({
  selector: 'app-rounds-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, NgIcon, HlmBadge, HlmButton, HlmCard, HlmSkeleton, HlmSwitch, HlmTableImports],
  viewProviders: [icons],
  templateUrl: './rounds.page.html',
})
export class RoundsPage {
  private readonly store = inject(ConsoleStore);
  private readonly router = inject(Router);
  readonly daysLabel = daysLabel;
  readonly formatWhen = formatWhen;
  readonly formatDate = formatDate;
  readonly week = week;

  readonly schedules = this.store.schedules;
  readonly activeCount = this.store.activeCount;
  readonly loggedIn = this.store.loggedIn;
  readonly loggingIn = this.store.loggingIn;
  readonly loadError = this.store.loadError;
  readonly confirm = this.store.confirm;
  /** Viewers see the rounds but not the buttons that change or send them. */
  readonly canEdit = inject(TeamStore).canEdit;

  edit(s: ScheduleView | 'new') {
    this.confirm.set(null);
    void this.router.navigate(s === 'new' ? ['/rounds', 'new'] : ['/rounds', s.id, 'edit']);
  }
  startLogin() {
    void this.store.startLogin();
  }
  toggle(s: ScheduleView) {
    void this.store.toggle(s);
  }
  sendNow(s: ScheduleView) {
    void this.store.sendNow(s);
  }
  remove(s: ScheduleView) {
    void this.store.remove(s);
  }
  asking(kind: 'send' | 'remove', id: number) {
    return this.store.asking(kind, id);
  }
  ask(kind: 'send' | 'remove', id: number) {
    this.store.ask(kind, id);
  }
  /** Which account a round sends from, shown only when the team has more than one. */
  senderName(s: ScheduleView) {
    const accounts = this.store.accounts() ?? [];
    if (accounts.length < 2) return '';
    return (accounts.find((a) => a.id === s.lineAccountId) ?? accounts[0])?.name ?? '';
  }
  groupNames(s: ScheduleView) {
    return s.targets.map((t) => t.groupName || t.groupId).join(', ');
  }
}
