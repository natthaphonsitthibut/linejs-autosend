import { ChangeDetectionStrategy, Component, inject, input, type OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HlmAlert } from '@spartan-ng/helm/alert';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCard } from '@spartan-ng/helm/card';
import { type Invitation, roleLabel, teams } from '../../api';
import { AuthStore } from '../../core/state/auth.store';
import { text } from '../../core/state/console.store';
import { TeamStore } from '../../core/state/team.store';

/** /invite/:token — an invitation link: which team and role, then joining it. */
@Component({
  selector: 'app-invite-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, HlmAlert, HlmButton, HlmCard],
  templateUrl: './invite.page.html',
})
export class InvitePage implements OnInit {
  readonly token = input.required<string>();
  readonly auth = inject(AuthStore);
  private readonly store = inject(TeamStore);
  readonly roleLabel = roleLabel;
  readonly invitation = signal<Invitation | null>(null);
  readonly error = signal('');
  readonly busy = signal(false);

  ngOnInit() {
    void this.load();
  }
  private async load() {
    try {
      this.invitation.set(await teams.invitation(this.token()));
    } catch (e) {
      this.error.set(text(e));
    }
  }
  async accept() {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const { workspaceId } = await teams.accept(this.token());
      this.store.choose(workspaceId);
    } catch (e) {
      this.error.set(text(e));
      this.busy.set(false);
    }
  }
  signOut() {
    void this.auth.logout(`/login?next=${encodeURIComponent('/invite/' + this.token())}`);
  }
}
