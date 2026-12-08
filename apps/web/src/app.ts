import { ChangeDetectionStrategy, Component, computed, OnDestroy, OnInit, signal } from '@angular/core';
import { AccountStatus, api, ApiError, daysLabel, Delivery, formatStamp, formatWhen, Group, LoginState, ScheduleView, Settings, statusLabel } from './api';
import { Editor } from './editor';
import { Qr } from './qr';

type Confirm = { kind: 'send' | 'remove' | 'resend' | 'logout'; id: number } | null;

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Editor, Qr],
  templateUrl: './app.html',
})
export class App implements OnInit, OnDestroy {
  readonly statusLabel = statusLabel;
  readonly daysLabel = daysLabel;
  readonly formatWhen = formatWhen;
  readonly formatStamp = formatStamp;

  readonly settings = signal<Settings | null>(null);
  readonly account = signal<AccountStatus | null>(null);
  readonly login = signal<LoginState>({ step: 'idle' });
  readonly groups = signal<Group[]>([]);
  readonly groupsError = signal('');
  readonly schedules = signal<ScheduleView[] | null>(null);
  readonly history = signal<Delivery[] | null>(null);
  readonly editing = signal<ScheduleView | 'new' | null>(null);
  readonly confirm = signal<Confirm>(null);
  readonly opened = signal<number | null>(null);
  readonly error = signal('');
  readonly notice = signal('');

  readonly loggedIn = computed(() => this.account()?.loggedIn === true);
  readonly loggingIn = computed(() => ['starting', 'scan', 'pin'].includes(this.login().step));
  readonly sending = computed(() => this.history()?.some(d => d.status === 'sending') ?? false);
  readonly editingSchedule = computed(() => { const e = this.editing(); return e === 'new' ? null : e; });

  private timers: ReturnType<typeof setTimeout>[] = [];
  private loginTimer?: ReturnType<typeof setTimeout>;

  async ngOnInit() {
    await Promise.all([this.loadSettings(), this.loadAccount(), this.loadSchedules(), this.loadHistory()]);
    if (this.loggedIn()) void this.loadGroups();
    this.loop();
  }
  ngOnDestroy() { this.timers.forEach(clearTimeout); clearTimeout(this.loginTimer); }

  /** Keeps history and next-run times fresh: quickly while something is sending. */
  private loop() {
    const t = setTimeout(async () => {
      if (!document.hidden) await Promise.all([this.loadHistory(), this.loadSchedules()]);
      this.loop();
    }, this.sending() ? 2000 : 15000);
    this.timers = [t];
  }

  async loadSettings() { try { this.settings.set(await api.settings()); } catch (e) { this.fail(e); } }
  async loadAccount() {
    try { const a = await api.account(); this.account.set(a); this.login.set(a.login); } catch (e) { this.fail(e); }
  }
  async loadSchedules() { try { this.schedules.set(await api.schedules()); } catch (e) { this.fail(e); } }
  async loadHistory() { try { this.history.set(await api.history()); } catch (e) { this.fail(e); } }
  async loadGroups() {
    this.groupsError.set('');
    try { this.groups.set(await api.groups()); } catch (e) { this.groupsError.set(text(e)); }
  }

  async startLogin() {
    this.error.set('');
    try { this.login.set(await api.startLogin()); this.pollLogin(); } catch (e) { this.fail(e); }
  }
  private pollLogin() {
    clearTimeout(this.loginTimer);
    this.loginTimer = setTimeout(async () => {
      try {
        const state = await api.loginState();
        this.login.set(state);
        if (state.step === 'done') { await this.loadAccount(); this.notice.set('เข้าสู่ระบบ LINE แล้ว'); void this.loadGroups(); return; }
        if (state.step === 'failed') return;
      } catch (e) { this.fail(e); }
      this.pollLogin();
    }, 1000);
  }
  async cancelLogin() { await api.cancelLogin().catch(() => undefined); this.login.set({ step: 'idle' }); clearTimeout(this.loginTimer); }
  async logout() {
    this.confirm.set(null);
    try { await api.logout(); this.groups.set([]); await this.loadAccount(); this.notice.set('ออกจากระบบ LINE แล้ว'); } catch (e) { this.fail(e); }
  }

  edit(s: ScheduleView | 'new') { this.editing.set(s); this.notice.set(''); if (this.loggedIn() && !this.groups().length) void this.loadGroups(); }
  async saved(s: ScheduleView) {
    this.editing.set(null);
    this.notice.set('บันทึกรอบ "' + s.name + '" แล้ว' + (s.nextRun ? ' ส่งครั้งถัดไป ' + formatWhen(s.nextRun) : ''));
    await this.loadSchedules();
  }
  async toggle(s: ScheduleView) {
    const { id, updatedAt, nextRun, ...input } = s;
    try { await api.update(id, { ...input, enabled: !s.enabled }); await this.loadSchedules(); } catch (e) { this.fail(e); }
  }
  async sendNow(s: ScheduleView) {
    this.confirm.set(null);
    try {
      const r = await api.sendNow(s.id);
      this.notice.set('เริ่มส่งรอบ "' + s.name + '" เข้า ' + r.groups + ' กลุ่มแล้ว');
      await this.refreshSoon();
    } catch (e) { this.fail(e); }
  }
  async remove(s: ScheduleView) {
    this.confirm.set(null);
    try { await api.remove(s.id); this.notice.set('ลบรอบ "' + s.name + '" แล้ว'); await this.loadSchedules(); } catch (e) { this.fail(e); }
  }
  async resend(d: Delivery) {
    this.confirm.set(null);
    try { await api.resend(d.id); this.notice.set('เริ่มส่งซ้ำเข้า "' + d.groupName + '" แล้ว'); await this.refreshSoon(); } catch (e) { this.fail(e); }
  }
  async refreshSoon() { await this.loadHistory(); this.loop(); }
  asking(kind: NonNullable<Confirm>['kind'], id: number) { const c = this.confirm(); return c?.kind === kind && c.id === id; }
  ask(kind: NonNullable<Confirm>['kind'], id: number) { this.confirm.set({ kind, id }); }
  toggleOpen(id: number) { this.opened.update(o => (o === id ? null : id)); }

  private fail(e: unknown) { this.error.set(text(e)); }
}
const text = (e: unknown) => (e instanceof ApiError ? e.message : 'ทำรายการไม่สำเร็จ');
