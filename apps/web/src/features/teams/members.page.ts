import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { HlmAlert } from '@spartan-ng/helm/alert';
import { HlmBadge } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCard } from '@spartan-ng/helm/card';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmLabel } from '@spartan-ng/helm/label';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { HlmToggleGroupImports } from '@spartan-ng/helm/toggle-group';
import {
  api,
  formatStamp,
  type LineAccount,
  type Member,
  type OaChannel,
  type NewInvitation,
  type PendingInvitation,
  roleLabel,
  teams,
} from '../../api';
import { AuthStore } from '../../core/state/auth.store';
import { ConsoleStore, text } from '../../core/state/console.store';
import { TeamStore } from '../../core/state/team.store';
import { Toasts } from '../../toast';

type Ask = { kind: 'remove' | 'transfer' | 'leave' | 'delete' | 'account' | 'oa'; id: number } | null;

/**
 * /team: the team in use — its name, members and roles, invitations, LINE accounts and OA, transfer and deletion
 * (owner), leaving.
 */
@Component({
  selector: 'app-members-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    HlmAlert,
    HlmBadge,
    HlmButton,
    HlmCard,
    HlmInput,
    HlmLabel,
    HlmTableImports,
    HlmToggleGroupImports,
  ],
  templateUrl: './members.page.html',
})
export class MembersPage {
  readonly store = inject(TeamStore);
  private readonly auth = inject(AuthStore);
  private readonly toasts = inject(Toasts);
  private readonly console = inject(ConsoleStore);
  readonly roleLabel = roleLabel;
  /** The team's LINE accounts (from the console's store, kept live by the change feed). */
  readonly accounts = this.console.accounts;
  readonly accountName = signal('');
  readonly oa = signal<OaChannel | null>(null);
  readonly oaName = signal('');
  readonly oaSecret = signal('');
  readonly oaToken = signal('');
  /** The webhook URL to give LINE Developers (this server's address must be reachable over HTTPS). */
  readonly oaWebhook = computed(() => {
    const c = this.oa();
    return c ? location.origin + c.webhookPath : '';
  });
  readonly formatStamp = formatStamp;

  readonly team = this.store.current;
  readonly members = signal<Member[] | null>(null);
  readonly invitations = signal<PendingInvitation[]>([]);
  readonly name = signal(this.team()?.name ?? '');
  readonly inviteEmail = signal('');
  readonly inviteRole = signal<PendingInvitation['role']>('editor');
  readonly made = signal<NewInvitation | null>(null);
  readonly error = signal('');
  readonly ask = signal<Ask>(null);
  readonly me = computed(() => this.members()?.find((m) => m.email === this.auth.user()?.email) ?? null);
  /** The link to pass on, as the invited person will open it. */
  readonly madeLink = computed(() => {
    const m = this.made();
    return m ? location.origin + m.link : '';
  });

  constructor() {
    void this.load();
  }
  private get id() {
    return this.team()?.id ?? 0;
  }
  async load() {
    try {
      this.members.set(await teams.members(this.id));
      if (this.store.isOwner()) {
        this.invitations.set(await teams.invitations(this.id));
        const { channel } = await api.oa();
        this.oa.set(channel);
        if (channel) this.oaName.set(channel.name);
      }
    } catch (e) {
      this.toasts.show(text(e), 'error');
    }
  }
  private async run(work: () => Promise<unknown>, done: string) {
    this.ask.set(null);
    this.error.set('');
    try {
      await work();
      if (done) this.toasts.show(done);
      await this.store.refresh();
      await this.load();
    } catch (e) {
      this.error.set(text(e));
    }
  }
  rename() {
    void this.run(() => teams.rename(this.id, this.name()), 'เปลี่ยนชื่อทีมแล้ว');
  }
  setRole(m: Member, role: unknown) {
    if (role !== 'editor' && role !== 'viewer') return;
    void this.run(() => teams.setRole(this.id, m.userId, role), `${m.email} เป็น${roleLabel[role]}แล้ว`);
  }
  remove(m: Member) {
    void this.run(() => teams.removeMember(this.id, m.userId), `นำ ${m.email} ออกจากทีมแล้ว`);
  }
  transfer(m: Member) {
    void this.run(() => teams.transfer(this.id, m.userId), `โอนความเป็นเจ้าของทีมให้ ${m.email} แล้ว`);
  }
  async leave() {
    const me = this.me();
    if (!me) return;
    this.ask.set(null);
    try {
      await teams.removeMember(this.id, me.userId);
      window.location.assign('/teams');
    } catch (e) {
      this.error.set(text(e));
    }
  }
  async invite() {
    this.error.set('');
    try {
      this.made.set(await teams.invite(this.id, this.inviteEmail(), this.inviteRole()));
      this.inviteEmail.set('');
      this.invitations.set(await teams.invitations(this.id));
    } catch (e) {
      this.error.set(text(e));
    }
  }
  async copyLink() {
    await navigator.clipboard.writeText(this.madeLink()).catch(() => undefined);
    this.toasts.show('คัดลอกลิงก์คำเชิญแล้ว', 'info');
  }
  revoke(i: PendingInvitation) {
    void this.run(() => teams.revoke(this.id, i.id), `ยกเลิกคำเชิญ ${i.email} แล้ว`);
  }
  addAccount() {
    const name = this.accountName().trim();
    void this.run(async () => {
      await api.createAccount(name || undefined);
      this.accountName.set('');
      await this.console.loadAccount();
    }, 'เพิ่มบัญชี LINE แล้ว');
  }
  removeAccount(a: LineAccount) {
    void this.run(async () => {
      await api.removeAccount(a.id);
      await this.console.loadAccount();
    }, `ลบบัญชี "${a.name}" แล้ว`);
  }
  saveOa() {
    const settings = {
      name: this.oaName().trim(),
      ...(this.oaSecret().trim() ? { channelSecret: this.oaSecret().trim() } : {}),
      ...(this.oaToken().trim() ? { accessToken: this.oaToken().trim() } : {}),
    };
    void this.run(async () => {
      this.oa.set((await api.saveOa(settings)).channel);
      this.oaSecret.set('');
      this.oaToken.set('');
    }, 'บันทึกการตั้งค่า LINE OA แล้ว');
  }
  removeOa() {
    void this.run(async () => {
      await api.removeOa();
      this.oa.set(null);
    }, 'ลบการตั้งค่า LINE OA แล้ว');
  }
  async copyWebhook() {
    await navigator.clipboard.writeText(this.oaWebhook()).catch(() => undefined);
    this.toasts.show('คัดลอก URL webhook แล้ว', 'info');
  }
  async deleteTeam() {
    this.ask.set(null);
    try {
      await teams.remove(this.id);
      window.location.assign('/teams');
    } catch (e) {
      this.error.set(text(e));
    }
  }
  asking(kind: NonNullable<Ask>['kind'], id: number) {
    const a = this.ask();
    return a?.kind === kind && a.id === id;
  }
}
