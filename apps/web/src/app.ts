import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  inject,
  type OnDestroy,
  type OnInit,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import {
  type AccountStatus,
  api,
  ApiError,
  daysLabel,
  type Delivery,
  formatStamp,
  formatWhen,
  type Group,
  type LoginState,
  type ScheduleView,
  type SessionEvent,
  sessionEventLabel,
  type SessionState,
  type Settings,
  statusLabel,
  week,
} from './api';
import { NgIcon } from '@ng-icons/core';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmAlert } from '@spartan-ng/helm/alert';
import { HlmBadge } from '@spartan-ng/helm/badge';
import { HlmCard } from '@spartan-ng/helm/card';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { HlmSwitch } from '@spartan-ng/helm/switch';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { HlmTabsImports } from '@spartan-ng/helm/tabs';
import { Editor } from './editor';
import { icons } from './icons';
import { Qr } from './qr';
import { ToastHost, Toasts } from './toast';

type Confirm = { kind: 'send' | 'remove' | 'resend' | 'logout'; id: number } | null;
type View = 'rounds' | 'history';

/** What a session check tells the owner. */
const sessionToast: Record<SessionState['state'], [string, 'ok' | 'info' | 'error']> = {
  ok: ['การเชื่อมต่อบัญชี LINE ใช้งานได้ตามปกติ', 'ok'],
  expired: ['การเชื่อมต่อบัญชี LINE หลุด โปรดเชื่อมต่อใหม่', 'error'],
  unreachable: ['ตรวจสอบการเชื่อมต่อไม่ได้ชั่วคราว ระบบจะลองอีกครั้งอัตโนมัติ', 'info'],
  unchecked: ['ยังไม่ได้เชื่อมต่อบัญชี LINE', 'info'],
};

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    Editor,
    Qr,
    ToastHost,
    NgIcon,
    HlmButton,
    HlmSwitch,
    HlmAlert,
    HlmBadge,
    HlmCard,
    HlmSkeleton,
    HlmTableImports,
    HlmTabsImports,
  ],
  viewProviders: [icons],
  templateUrl: './app.html',
})
export class App implements OnInit, OnDestroy {
  private readonly toasts = inject(Toasts);
  readonly statusLabel = statusLabel;
  readonly sessionEventLabel = sessionEventLabel;
  readonly daysLabel = daysLabel;
  readonly formatWhen = formatWhen;
  readonly formatStamp = formatStamp;
  readonly week = week;

  readonly view = signal<View>('rounds');
  /** Which way the content slides when the tab changes: towards the tab that was picked. */
  readonly slide = signal<'from-left' | 'from-right' | 'none'>('none');
  readonly refreshing = signal(false);
  readonly settings = signal<Settings | null>(null);
  readonly account = signal<AccountStatus | null>(null);
  readonly login = signal<LoginState>({ step: 'idle' });
  readonly groups = signal<Group[]>([]);
  readonly groupsError = signal('');
  readonly schedules = signal<ScheduleView[] | null>(null);
  readonly history = signal<Delivery[] | null>(null);
  /** Connections, drops and disconnections of the LINE account, newest first. */
  readonly sessions = signal<SessionEvent[] | null>(null);
  readonly editing = signal<ScheduleView | 'new' | null>(null);
  readonly confirm = signal<Confirm>(null);
  readonly opened = signal<number | null>(null);
  readonly loadError = signal('');
  /** History rows that arrived after the first load; they get a short highlight. */
  readonly fresh = signal<Set<number>>(new Set());

  /** Hides a profile picture that fails to load, falling back to the generic icon. */
  readonly pictureFailed = signal(false);
  readonly loggedIn = computed(() => this.account()?.loggedIn === true);
  /** A saved session that LINE no longer accepts: rounds will fail until the owner reconnects. */
  readonly expired = computed(() => this.loggedIn() && this.account()?.session.state === 'expired');
  /** "หลุดเมื่อ 12:10 น. · สาเหตุ: …" for the drop banner. */
  readonly dropNote = computed(() => {
    const session = this.account()?.session;
    if (!session?.since) return '';
    const when = `หลุดเมื่อ ${formatStamp(session.since).time.slice(0, 5)} น.`;
    return session.reason ? `${when} · สาเหตุ: ${session.reason}` : when;
  });
  /** Whether the live change feed is connected (falls back to a slow poll when it is not). */
  readonly live = signal(false);
  readonly checking = signal(false);
  readonly loggingIn = computed(() => ['starting', 'scan', 'pin'].includes(this.login().step));
  readonly sending = computed(() => this.history()?.some((d) => d.status === 'sending') ?? false);
  readonly attention = computed(
    () => this.history()?.filter((d) => d.status === 'failed' || d.status === 'unknown').length ?? 0,
  );
  readonly editingSchedule = computed(() => {
    const e = this.editing();
    return e === 'new' ? null : e;
  });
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
  private ticker?: ReturnType<typeof setInterval> | undefined;
  readonly loginStep = computed(
    () => ({ starting: 1, scan: 1, pin: 2, done: 3, failed: 0, idle: 0 })[this.login().step],
  );

  private readonly tabEls = viewChildren<ElementRef<HTMLElement>>('tab');
  private readonly indicator = viewChild<ElementRef<HTMLElement>>('indicator');
  private readonly onResize = () => {
    this.placeIndicator();
  };
  private readonly tabSizes = new ResizeObserver(() => {
    this.placeIndicator();
  });

  constructor() {
    // Slide the tab underline to the active tab after every render that changes the view.
    afterRenderEffect({
      write: () => {
        this.view();
        const tabs = this.tabEls().map((t) => t.nativeElement);
        // Tabs change width when fonts load or a count badge appears; keep the underline matched.
        this.tabSizes.disconnect();
        tabs.forEach((t) => {
          this.tabSizes.observe(t);
        });
        this.placeIndicator();
      },
    });
    window.addEventListener('resize', this.onResize);
  }
  private placeIndicator() {
    const bar = this.indicator()?.nativeElement;
    const tab = this.tabEls().at(this.view() === 'rounds' ? 0 : 1)?.nativeElement;
    if (!bar || !tab) return;
    bar.style.width = `${tab.offsetWidth}px`;
    bar.style.transform = `translateX(${tab.offsetLeft}px)`;
    // No slide on the first placement; animate every move after that.
    if (!('ready' in bar.dataset))
      requestAnimationFrame(() => {
        bar.dataset['ready'] = '1';
      });
  }

  private seen: Set<number> | null = null;
  private timer?: ReturnType<typeof setTimeout>;
  private loginTimer?: ReturnType<typeof setTimeout>;

  ngOnInit() {
    void this.init();
  }
  private async init() {
    await Promise.all([
      this.loadSettings(),
      this.loadAccount(true),
      this.loadSchedules(),
      this.loadHistory(),
    ]);
    if (this.loggedIn()) void this.loadGroups();
    this.listen();
    this.loop();
  }

  private feed?: EventSource;
  private pending = new Set<string>();
  private flush?: ReturnType<typeof setTimeout>;
  /** Server-sent change feed: reload only what changed, batched within 150 ms. */
  private listen() {
    if (this.feed) return;
    const feed = new EventSource('/api/events');
    this.feed = feed;
    feed.onopen = () => {
      this.live.set(true);
    };
    feed.onerror = () => {
      this.live.set(false);
    };
    for (const type of ['deliveries', 'schedules', 'account']) {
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
        k === 'deliveries'
          ? this.loadHistory()
          : k === 'schedules'
            ? this.loadSchedules()
            : this.loadAccount(),
      ),
    );
    if (!wasExpired && this.expired()) this.toasts.show('การเชื่อมต่อบัญชี LINE หลุด โปรดเชื่อมต่อใหม่', 'error');
  }
  async checkSession() {
    if (this.checking()) return;
    this.checking.set(true);
    try {
      const s = await api.checkSession();
      await this.loadAccount();
      const [message, tone] = sessionToast[s.state];
      this.toasts.show(message, tone);
    } catch (e) {
      this.toasts.show(text(e), 'error');
    } finally {
      this.checking.set(false);
    }
  }
  ngOnDestroy() {
    this.feed?.close();
    clearTimeout(this.flush);
    clearTimeout(this.timer);
    clearTimeout(this.loginTimer);
    clearInterval(this.ticker);
    window.removeEventListener('resize', this.onResize);
    this.tabSizes.disconnect();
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

  async retryLoad() {
    this.loadError.set('');
    await this.init();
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
      const [a, sessions] = await Promise.all([api.account(), api.sessions()]);
      this.account.set(a);
      this.sessions.set(sessions);
      // A failure left over from an earlier visit is not news: clear it instead of showing it again.
      if (first && a.login.step === 'failed') {
        await api.cancelLogin().catch(() => undefined);
        this.login.set({ step: 'idle' });
      } else this.login.set(a.login);
      if (this.loggingIn()) this.pollLogin();
    } catch (e) {
      this.loadError.set(text(e));
    }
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
  readonly groupsLoading = signal(false);
  async loadGroups() {
    if (this.groupsLoading()) return;
    this.groupsError.set('');
    this.groupsLoading.set(true);
    try {
      const [list] = await Promise.all([api.groups(), new Promise((r) => setTimeout(r, 600))]);
      this.groups.set(list);
    } catch (e) {
      this.groupsError.set(text(e));
    } finally {
      this.groupsLoading.set(false);
    }
  }

  async startLogin() {
    try {
      this.login.set(await api.startLogin());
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
        const state = await api.loginState();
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
    await api.cancelLogin().catch(() => undefined);
    this.login.set({ step: 'idle' });
  }
  async logout() {
    this.confirm.set(null);
    try {
      await api.logout();
      this.groups.set([]);
      await this.loadAccount();
      this.toasts.show('ยกเลิกการเชื่อมต่อบัญชี LINE แล้ว', 'info');
    } catch (e) {
      this.toasts.show(text(e), 'error');
    }
  }

  edit(s: ScheduleView | 'new') {
    this.confirm.set(null);
    this.editing.set(s);
    if (this.loggedIn() && !this.groups().length) void this.loadGroups();
    window.scrollTo({ top: 0 });
  }
  async saved(s: ScheduleView) {
    this.editing.set(null);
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
  testSent(group: string) {
    this.toasts.show('ส่งข้อความทดสอบไปยัง "' + group + '" แล้ว');
    void this.refreshSoon();
  }
  async refreshSoon() {
    await this.loadHistory();
    this.loop();
  }
  go(next: View) {
    if (next === this.view()) return;
    this.slide.set(next === 'history' ? 'from-right' : 'from-left');
    this.view.set(next);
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
  toggleOpen(id: number) {
    this.opened.update((o) => (o === id ? null : id));
  }
  groupNames(s: ScheduleView) {
    return s.targets.map((t) => t.groupName || t.groupId).join(', ');
  }
}
const text = (e: unknown) => (e instanceof ApiError ? e.message : 'ดำเนินการไม่สำเร็จ');
