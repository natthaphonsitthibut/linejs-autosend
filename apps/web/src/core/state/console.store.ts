import { computed, inject, Injectable, type OnDestroy, signal } from '@angular/core';
import {
  type Acknowledgement,
  type AccountStatus,
  api,
  ApiError,
  eventsUrl,
  type Delivery,
  formatStamp,
  type Group,
  type LineAccount,
  type LoginState,
  type ScheduleView,
  type SessionEvent,
  type SessionState,
  type Settings,
} from '@core/api/api.client';
import { Toasts } from '@core/ui/toast';
import { AuthStore } from '@core/state/auth.store';
import { TeamStore } from '@core/state/team.store';

export type Confirm = { kind: 'send' | 'remove' | 'resend' | 'check' | 'logout'; id: number } | null;

/** What a session check tells the owner. */
const sessionToast: Record<SessionState['state'], [string, 'ok' | 'info' | 'error']> = {
  ok: ['การเชื่อมต่อบัญชี LINE ใช้งานได้ตามปกติ', 'ok'],
  expired: ['การเชื่อมต่อบัญชี LINE หลุด โปรดเชื่อมต่อใหม่', 'error'],
  unreachable: ['ตรวจสอบการเชื่อมต่อไม่ได้ชั่วคราว ระบบจะลองอีกครั้งอัตโนมัติ', 'info'],
  unchecked: ['ยังไม่ได้เชื่อมต่อบัญชี LINE', 'info'],
};

/**
 * The console's data, shared by every page: the LINE account and its login, rounds, delivery history and
 * connection history, kept fresh by the server's change feed. Pages read the signals and call the actions.
 */
@Injectable({ providedIn: 'root' })
export class ConsoleStore implements OnDestroy {
  private readonly toasts = inject(Toasts);
  private readonly teams = inject(TeamStore);
  private readonly auth = inject(AuthStore);

  readonly settings = signal<Settings | null>(null);
  /** The team's LINE accounts, each with its status (null until loaded). */
  readonly accounts = signal<LineAccount[] | null>(null);
  /** The account the header shows and connects (kept per team in this browser); null: the team has none yet. */
  readonly accountId = signal<number | null>(null);
  /** The shown account's status; a team without accounts reads as one not connected yet. */
  readonly account = computed<AccountStatus | null>(() => {
    const list = this.accounts();
    if (!list) return null;
    return list.find((x) => x.id === this.accountId()) ?? noAccount;
  });
  /** The groups below belong to this account. */
  readonly groupsOf = signal<number | null>(null);
  readonly login = signal<LoginState>({ step: 'idle' });
  readonly groups = signal<Group[]>([]);
  readonly groupsError = signal('');
  readonly groupsLoading = signal(false);
  readonly schedules = signal<ScheduleView[] | null>(null);
  readonly history = signal<Delivery[] | null>(null);
  /** Connections, drops and disconnections of the LINE account, newest first. */
  readonly sessions = signal<SessionEvent[] | null>(null);
  /** Who acknowledged which case through the LINE OA, newest first. */
  readonly acknowledgements = signal<Acknowledgement[] | null>(null);
  /** The one action waiting for the owner's confirmation, anywhere on screen. */
  readonly confirm = signal<Confirm>(null);
  readonly loadError = signal('');
  /** History rows that arrived after the first load; they get a short highlight. */
  readonly fresh = signal<Set<number>>(new Set());
  /** Whether the live change feed is connected (falls back to a slow poll when it is not). */
  readonly live = signal(false);
  readonly checking = signal(false);
  readonly refreshing = signal(false);

  readonly loggedIn = computed(() => this.account()?.loggedIn === true);
  /** A saved session that LINE no longer accepts: rounds will fail until the owner reconnects. */
  /** Editors connect an account nobody is connected to (only the owner creates the team's first); a connection is ended or replaced by its connector or the owner. */
  readonly mayConnect = computed(() =>
    this.accountId() === null ? this.teams.isOwner() : this.teams.canEdit(),
  );
  readonly handlesConnection = computed(() => {
    const by = this.account()?.connectedBy ?? null;
    return this.teams.isOwner() || (by !== null && by === this.auth.user()?.email);
  });
  readonly expired = computed(() => this.loggedIn() && this.account()?.session.state === 'expired');
  /** "หลุดเมื่อ 12:10 น. · สาเหตุ: …" for the drop banner. */
  readonly dropNote = computed(() => {
    const session = this.account()?.session;
    if (!session?.since) return '';
    const when = `หลุดเมื่อ ${formatStamp(session.since).time.slice(0, 5)} น.`;
    return session.reason ? `${when} · สาเหตุ: ${session.reason}` : when;
  });
  readonly loggingIn = computed(() => ['starting', 'scan', 'pin'].includes(this.login().step));
  readonly sending = computed(() => this.history()?.some((d) => d.status === 'sending') ?? false);
  /** Deliveries the owner should look at: not sent, or sent without LINE's confirmation. */
  readonly attention = computed(
    () => this.history()?.filter((d) => d.status === 'failed' || d.status === 'unknown').length ?? 0,
  );
  readonly activeCount = computed(() => this.schedules()?.filter((s) => s.enabled).length ?? 0);

  /** Seconds left on the QR/PIN, ticking once a second while connecting. */
  private readonly now = signal(Date.now());
  readonly loginLeft = computed(() => {
    const l = this.login();
    return l.step === 'scan' || l.step === 'pin'
      ? Math.max(0, Math.ceil((Date.parse(l.expiresAt) - this.now()) / 1000))
      : null;
  });
  readonly loginTotal = 180;
  readonly loginClock = computed(() => {
    const s = this.loginLeft() ?? 0;
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  });
  readonly loginStep = computed(
    () => ({ starting: 1, scan: 1, pin: 2, done: 3, failed: 0, idle: 0 })[this.login().step],
  );

  private started = false;
  private seen: Set<number> | null = null;
  private timer?: ReturnType<typeof setTimeout>;
  private loginTimer?: ReturnType<typeof setTimeout>;
  private ticker?: ReturnType<typeof setInterval> | undefined;
  private feed?: EventSource;
  private pending = new Set<string>();
  private flush?: ReturnType<typeof setTimeout>;

  /** Loads everything once and starts listening for changes; later calls do nothing. */
  start() {
    if (this.started) return;
    this.started = true;
    void this.init();
  }
  private async init() {
    await Promise.all([
      this.loadSettings(),
      this.loadAccount(true),
      this.loadSchedules(),
      this.loadHistory(),
      this.loadAcknowledgements(),
    ]);
    if (this.loggedIn()) void this.loadGroups();
    this.listen();
    this.loop();
  }
  async retryLoad() {
    this.loadError.set('');
    await this.init();
  }
  ngOnDestroy() {
    this.feed?.close();
    clearTimeout(this.flush);
    clearTimeout(this.timer);
    clearTimeout(this.loginTimer);
    clearInterval(this.ticker);
  }

  /** Server-sent change feed: reload only what changed, batched within 150 ms. */
  private listen() {
    if (this.feed) return;
    const feed = new EventSource(eventsUrl());
    this.feed = feed;
    feed.onopen = () => {
      this.live.set(true);
    };
    feed.onerror = () => {
      this.live.set(false);
    };
    for (const type of ['deliveries', 'schedules', 'account', 'acknowledgements', 'workspace']) {
      feed.addEventListener(type, () => {
        this.pending.add(type);
        clearTimeout(this.flush);
        this.flush = setTimeout(() => void this.applyChanges(), 150);
      });
    }
  }
  private async applyChanges() {
    const kinds = [...this.pending];
    this.pending.clear();
    const wasExpired = this.expired();
    await Promise.all(
      kinds.map((k) =>
        k === 'workspace'
          ? this.teams.refresh()
          : k === 'deliveries'
            ? this.loadHistory()
            : k === 'schedules'
              ? this.loadSchedules()
              : k === 'acknowledgements'
                ? this.loadAcknowledgements()
                : this.loadAccount(),
      ),
    );
    if (!wasExpired && this.expired()) this.toasts.show('การเชื่อมต่อบัญชี LINE หลุด โปรดเชื่อมต่อใหม่', 'error');
  }
  /**
   * Safety net behind the live feed: refreshes next-run times every minute, and every 3 s only while the feed is
   * down and something is still sending.
   */
  private loop() {
    clearTimeout(this.timer);
    this.timer = setTimeout(
      async () => {
        if (!document.hidden) await Promise.all([this.loadHistory(), this.loadSchedules()]);
        this.loop();
      },
      !this.live() && this.sending() ? 3000 : 60000,
    );
  }

  async loadSettings() {
    try {
      this.settings.set(await api.settings());
    } catch (e) {
      this.loadError.set(text(e));
    }
  }
  async loadAccount(first = false) {
    try {
      const list = await api.lineAccounts();
      const id = pickAccount(list, this.accountId() ?? Number(localStorage.getItem(this.accountKey())));
      this.accountId.set(id);
      this.sessions.set(id === null ? [] : await api.sessions(id));
      this.accounts.set(list);
      const a = this.account();
      if (!a) return;
      // A failure left over from an earlier visit is not news: clear it instead of showing it again.
      if (first && a.login.step === 'failed' && id !== null) {
        await api.cancelLogin(id).catch(() => undefined);
        this.login.set({ step: 'idle' });
      } else this.login.set(a.login);
      if (this.loggingIn()) this.pollLogin();
    } catch (e) {
      this.loadError.set(text(e));
    }
  }
  /** Shows another of the team's accounts in the header. */
  async chooseAccount(id: number) {
    if (id === this.accountId()) return;
    clearTimeout(this.loginTimer);
    this.accountId.set(id);
    localStorage.setItem(this.accountKey(), String(id));
    this.groups.set([]);
    this.groupsOf.set(null);
    await this.loadAccount();
    if (this.loggedIn()) void this.loadGroups();
  }
  private accountKey() {
    return `account:${String(this.teams.current()?.id ?? 0)}`;
  }
  async loadSchedules() {
    try {
      this.schedules.set(await api.schedules());
    } catch (e) {
      this.loadError.set(text(e));
    }
  }
  async loadHistory() {
    try {
      const rows = await api.history();
      const seen = this.seen;
      if (seen) {
        const added = rows.filter((r) => !seen.has(r.id)).map((r) => r.id);
        if (added.length) this.fresh.set(new Set(added));
      }
      this.seen = new Set(rows.map((r) => r.id));
      this.history.set(rows);
    } catch (e) {
      this.loadError.set(text(e));
    }
  }
  async loadAcknowledgements() {
    try {
      this.acknowledgements.set(await api.acknowledgements());
    } catch (e) {
      this.loadError.set(text(e));
    }
  }
  /** The groups of an account (the shown one unless another is named, e.g. the account a round sends from). */
  async loadGroups(accountId: number | null = this.accountId()) {
    if (this.groupsLoading() || accountId === null) return;
    this.groupsError.set('');
    this.groupsLoading.set(true);
    try {
      const [list] = await Promise.all([api.groups(accountId), new Promise((r) => setTimeout(r, 600))]);
      this.groupsOf.set(accountId);
      this.groups.set(list);
    } catch (e) {
      this.groupsError.set(text(e));
    } finally {
      this.groupsLoading.set(false);
    }
  }

  async checkSession() {
    if (this.checking()) return;
    this.checking.set(true);
    try {
      const id = this.accountId();
      if (id === null) return;
      const s = await api.checkSession(id);
      await this.loadAccount();
      const [message, tone] = sessionToast[s.state];
      this.toasts.show(message, tone);
    } catch (e) {
      this.toasts.show(text(e), 'error');
    } finally {
      this.checking.set(false);
    }
  }
  /** Connects the shown account; a team without one gets its first account here. */
  async startLogin() {
    try {
      let id = this.accountId();
      if (id === null) {
        id = (await api.createAccount()).id;
        this.accountId.set(id);
        localStorage.setItem(this.accountKey(), String(id));
        await this.loadAccount();
      }
      this.login.set(await api.startLogin(id));
      this.pollLogin();
    } catch (e) {
      this.toasts.show(text(e), 'error');
    }
  }
  private pollLogin() {
    clearTimeout(this.loginTimer);
    this.ticker ??= setInterval(() => {
      this.now.set(Date.now());
      if (!this.loggingIn()) {
        clearInterval(this.ticker);
        this.ticker = undefined;
      }
    }, 1000);
    this.loginTimer = setTimeout(async () => {
      try {
        const id = this.accountId();
        if (id === null) return;
        const state = await api.loginState(id);
        this.login.set(state);
        if (state.step === 'done') {
          await this.loadAccount();
          this.login.set({ step: 'idle' });
          this.toasts.show('เชื่อมต่อบัญชี LINE เรียบร้อยแล้ว');
          void this.loadGroups();
          return;
        }
        if (state.step === 'failed') return;
      } catch {
        /* keep polling: the server may be busy */
      }
      this.pollLogin();
    }, 1000);
  }
  async closeLogin() {
    clearTimeout(this.loginTimer);
    const id = this.accountId();
    if (id !== null) await api.cancelLogin(id).catch(() => undefined);
    this.login.set({ step: 'idle' });
  }
  async logout() {
    this.confirm.set(null);
    try {
      const id = this.accountId();
      if (id !== null) await api.logout(id);
      this.groups.set([]);
      await this.loadAccount();
      this.toasts.show('ยกเลิกการเชื่อมต่อบัญชี LINE แล้ว', 'info');
    } catch (e) {
      this.toasts.show(text(e), 'error');
    }
  }

  /** The groups list, fetched once the editor needs it. */
  needGroups(accountId: number | null = this.accountId()) {
    const connected = this.accounts()?.find((x) => x.id === accountId)?.loggedIn ?? false;
    if (connected && (this.groupsOf() !== accountId || !this.groups().length))
      void this.loadGroups(accountId);
  }
  async saved(s: ScheduleView) {
    this.toasts.show('บันทึกรอบการส่ง "' + s.name + '" เรียบร้อยแล้ว');
    await this.loadSchedules();
  }
  async toggle(s: ScheduleView) {
    const { id, updatedAt: _updatedAt, nextRun: _nextRun, ...input } = s;
    const enabled = !s.enabled;
    this.schedules.update((list) => list?.map((x) => (x.id === id ? { ...x, enabled } : x)) ?? null);
    try {
      await api.update(id, { ...input, enabled });
      this.toasts.show((enabled ? 'เปิดใช้งาน' : 'ระงับ') + 'รอบการส่ง "' + s.name + '" แล้ว', 'info');
    } catch (e) {
      this.toasts.show(text(e), 'error');
    }
    await this.loadSchedules();
  }
  async sendNow(s: ScheduleView) {
    this.confirm.set(null);
    try {
      const r = await api.sendNow(s.id);
      this.toasts.show(`เริ่มส่งรอบการส่ง "${s.name}" ไปยัง ${r.groups} กลุ่มแล้ว`);
      await this.refreshSoon();
    } catch (e) {
      this.toasts.show(text(e), 'error');
    }
  }
  async remove(s: ScheduleView) {
    this.confirm.set(null);
    try {
      await api.remove(s.id);
      this.toasts.show('ลบรอบการส่ง "' + s.name + '" แล้ว', 'info');
      await this.loadSchedules();
    } catch (e) {
      this.toasts.show(text(e), 'error');
    }
  }
  async resend(d: Delivery) {
    this.confirm.set(null);
    try {
      await api.resend(d.id);
      this.toasts.show('เริ่มส่งอีกครั้งไปยัง "' + d.groupName + '" แล้ว');
      await this.refreshSoon();
    } catch (e) {
      this.toasts.show(text(e), 'error');
    }
  }
  /** Settles a delivery LINE never confirmed, after the owner looked in the group. */
  async check(d: Delivery, arrived: boolean) {
    this.confirm.set(null);
    try {
      await api.check(d.id, arrived);
      this.toasts.show(
        arrived ? `บันทึกแล้วว่าข้อความถึง "${d.groupName}"` : `บันทึกแล้วว่าข้อความไม่ถึง "${d.groupName}" ส่งอีกครั้งได้`,
        arrived ? 'ok' : 'info',
      );
      await this.loadHistory();
    } catch (e) {
      this.toasts.show(text(e), 'error');
      await this.loadHistory();
    }
  }
  testSent(group: string) {
    this.toasts.show('ส่งข้อความทดสอบไปยัง "' + group + '" แล้ว');
    void this.refreshSoon();
  }
  async refreshSoon() {
    await this.loadHistory();
    this.loop();
  }
  /** Spins the icon for at least one full turn so a fast reload still reads as "refreshed". */
  async refresh() {
    if (this.refreshing()) return;
    this.refreshing.set(true);
    await Promise.all([this.loadHistory(), this.loadSchedules(), new Promise((r) => setTimeout(r, 700))]);
    this.refreshing.set(false);
    this.loop();
  }

  asking(kind: NonNullable<Confirm>['kind'], id: number) {
    const c = this.confirm();
    return c?.kind === kind && c.id === id;
  }
  ask(kind: NonNullable<Confirm>['kind'], id: number) {
    this.confirm.set({ kind, id });
  }
}
/** How a team without accounts reads in the header: not connected yet. */
const noAccount: AccountStatus = {
  loggedIn: false,
  displayName: null,
  pictureUrl: null,
  connectedBy: null,
  connectedAt: null,
  login: { step: 'idle' },
  session: { state: 'unchecked', checkedAt: null, since: null, reason: null },
};
/** The account to show: the one chosen before if it is still the team's, else the first. */
const pickAccount = (list: LineAccount[], wanted: number) =>
  (list.find((x) => x.id === wanted) ?? list[0])?.id ?? null;
export const text = (e: unknown) => (e instanceof ApiError ? e.message : 'ดำเนินการไม่สำเร็จ');
