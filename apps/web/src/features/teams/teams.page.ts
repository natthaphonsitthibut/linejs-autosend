import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { HlmAlert } from '@spartan-ng/helm/alert';
import { HlmBadge } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCard } from '@spartan-ng/helm/card';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmLabel } from '@spartan-ng/helm/label';
import { formatStamp, roleLabel, type Team, teams } from '@core/api/api.client';
import { text } from '@core/state/console.store';
import { TeamStore } from '@core/state/team.store';
import { Toasts } from '@core/ui/toast';

/** /teams: the person's teams (pick one to work in), a new team, and deleted teams the owner can restore. */
@Component({
  selector: 'app-teams-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HlmAlert, HlmBadge, HlmButton, HlmCard, HlmInput, HlmLabel],
  templateUrl: './teams.page.html',
})
export class TeamsPage {
  readonly store = inject(TeamStore);
  private readonly toasts = inject(Toasts);
  readonly roleLabel = roleLabel;
  readonly formatStamp = formatStamp;
  readonly name = signal('');
  readonly busy = signal(false);
  readonly error = signal('');

  constructor() {
    void this.store.refresh();
  }
  open(t: Team) {
    this.store.choose(t.id);
  }
  async create() {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const made = await teams.create(this.name());
      this.store.choose(made.id);
    } catch (e) {
      this.error.set(text(e));
      this.busy.set(false);
    }
  }
  async restore(t: Team) {
    try {
      await teams.restore(t.id);
      this.toasts.show(`กู้คืนทีม "${t.name}" แล้ว`);
      await this.store.refresh();
    } catch (e) {
      this.toasts.show(text(e), 'error');
    }
  }
}
