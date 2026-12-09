import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  type ElementRef,
  inject,
  type OnInit,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { NgIcon } from '@ng-icons/core';
import { HlmAlert } from '@spartan-ng/helm/alert';
import { HlmBadge } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCard } from '@spartan-ng/helm/card';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { HlmToggleGroupImports } from '@spartan-ng/helm/toggle-group';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { formatStamp } from '@core/api/api.client';
import { AuthStore } from '@core/state/auth.store';
import { ConsoleStore } from '@core/state/console.store';
import { TeamStore } from '@core/state/team.store';
import { icons } from '@core/ui/icons';
import { Qr } from '@core/ui/qr';
import { ToastHost } from '@core/ui/toast';

/** Which page a path belongs to, in menu order. */
/** Menu order, for the slide direction. */
const pageOf = (url: string) =>
  /^\/team(\/|\?|$)/.test(url)
    ? 3
    : url.startsWith('/acknowledgements')
      ? 2
      : url.startsWith('/history')
        ? 1
        : 0;

/**
 * The frame around every page: brand, LINE account, menu, alerts and the connect panel. The pages themselves
 * are routes (see app.routes.ts).
 */
@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    Qr,
    ToastHost,
    NgIcon,
    HlmButton,
    HlmAlert,
    HlmBadge,
    HlmTooltipImports,
    HlmToggleGroupImports,
    HlmCard,
    HlmSkeleton,
  ],
  viewProviders: [icons],
  templateUrl: './app.html',
})
export class App implements OnInit {
  readonly store = inject(ConsoleStore);
  readonly auth = inject(AuthStore);
  readonly team = inject(TeamStore);
  private readonly router = inject(Router);
  readonly formatStamp = formatStamp;

  readonly account = this.store.account;
  readonly login = this.store.login;
  readonly schedules = this.store.schedules;
  readonly attention = this.store.attention;
  readonly loggedIn = this.store.loggedIn;
  readonly loggingIn = this.store.loggingIn;
  readonly expired = this.store.expired;
  readonly mayConnect = this.store.mayConnect;
  readonly handlesConnection = this.store.handlesConnection;
  readonly dropNote = this.store.dropNote;
  readonly checking = this.store.checking;
  readonly loadError = this.store.loadError;
  readonly confirm = this.store.confirm;
  readonly loginStep = this.store.loginStep;
  readonly loginLeft = this.store.loginLeft;
  readonly loginClock = this.store.loginClock;
  readonly loginTotal = this.store.loginTotal;

  /** Hides a profile picture that fails to load, falling back to the generic icon. */
  readonly pictureFailed = signal(false);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  /** The round editor fills the page: no menu above it. */
  readonly editing = computed(() => /^\/rounds\/(new|\d+\/edit)/.test(this.url()));
  /** Which way the page slides in when the menu changes it: towards the page that was picked. */
  readonly slide = signal<'from-left' | 'from-right' | 'none'>('none');

  private readonly tabEls = viewChildren<ElementRef<HTMLElement>>('tab');
  private readonly indicator = viewChild<ElementRef<HTMLElement>>('indicator');
  private readonly tabSizes = new ResizeObserver(() => {
    this.placeIndicator();
  });

  constructor() {
    // Slide the menu underline to the current page after every render that changes it.
    afterRenderEffect({
      write: () => {
        this.url();
        const tabs = this.tabEls().map((t) => t.nativeElement);
        // Tabs change width when fonts load or a count badge appears; keep the underline matched.
        this.tabSizes.disconnect();
        tabs.forEach((t) => {
          this.tabSizes.observe(t);
        });
        this.placeIndicator();
      },
    });
    let page = pageOf(this.router.url);
    const moves = this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe((e) => {
      const next = pageOf(e.urlAfterRedirects);
      this.slide.set(next === page ? 'none' : next > page ? 'from-right' : 'from-left');
      page = next;
    });
    const onResize = () => {
      this.placeIndicator();
    };
    window.addEventListener('resize', onResize);
    inject(DestroyRef).onDestroy(() => {
      moves.unsubscribe();
      window.removeEventListener('resize', onResize);
      this.tabSizes.disconnect();
    });
  }
  ngOnInit() {
    void this.boot();
  }
  /** After logging in on the login page. */
  private readonly startOnLogin = effect(() => {
    if (this.auth.user()) void this.boot();
  });
  /** The console's data loads once someone is logged in and has a team to work in (start() runs only once). */
  private async boot() {
    if (!(await this.auth.known())) return;
    if (await this.team.known()) this.store.start();
  }
  /** Logs this browser out of the console (not the LINE account). */
  signOut() {
    void this.auth.logout();
  }
  private placeIndicator() {
    const bar = this.indicator()?.nativeElement;
    const tab = this.tabEls().at(pageOf(this.url()))?.nativeElement;
    if (!bar || !tab) return;
    bar.style.width = `${tab.offsetWidth}px`;
    bar.style.transform = `translateX(${tab.offsetLeft}px)`;
    // No slide on the first placement; animate every move after that.
    if (!('ready' in bar.dataset))
      requestAnimationFrame(() => {
        bar.dataset['ready'] = '1';
      });
  }

  retryLoad() {
    void this.store.retryLoad();
  }
  chooseAccount(value: unknown) {
    const id = Number(value);
    if (Number.isInteger(id) && id > 0) void this.store.chooseAccount(id);
  }
  checkSession() {
    void this.store.checkSession();
  }
  startLogin() {
    void this.store.startLogin();
  }
  closeLogin() {
    void this.store.closeLogin();
  }
  logout() {
    void this.store.logout();
  }
  asking(kind: 'logout', id: number) {
    return this.store.asking(kind, id);
  }
  ask(kind: 'logout', id: number) {
    this.store.ask(kind, id);
  }
}
