import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { HlmAlert } from '@spartan-ng/helm/alert';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCard } from '@spartan-ng/helm/card';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmLabel } from '@spartan-ng/helm/label';
import { ApiError } from '@core/api/api.client';
import { AuthStore } from '@core/state/auth.store';

/** /login: log in with e-mail and password, or create an account. */
@Component({
  selector: 'app-login-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HlmAlert, HlmButton, HlmCard, HlmInput, HlmLabel],
  templateUrl: './login.page.html',
})
export class LoginPage {
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  /** Where to go after logging in: back to the page that asked (only a path on this site). */
  private readonly next = (() => {
    const next = inject(ActivatedRoute).snapshot.queryParamMap.get('next') ?? '';
    return /^\/(?!\/)/.test(next) ? next : '/rounds';
  })();
  readonly mode = signal<'login' | 'signup'>('login');
  readonly email = signal('');
  readonly password = signal('');
  readonly busy = signal(false);
  readonly error = signal('');

  switchMode() {
    this.mode.update((m) => (m === 'login' ? 'signup' : 'login'));
    this.error.set('');
  }
  async submit() {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      if (this.mode() === 'login') await this.auth.login(this.email(), this.password());
      else await this.auth.signup(this.email(), this.password());
      await this.router.navigateByUrl(this.next);
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : 'ดำเนินการไม่สำเร็จ');
    } finally {
      this.busy.set(false);
    }
  }
}
