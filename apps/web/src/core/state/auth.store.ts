import { inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { auth, type Me, onUnauthorized } from '@core/api/api.client';

/** Who is logged in (undefined until asked once), and logging in, signing up and out. */
@Injectable({ providedIn: 'root' })
export class AuthStore {
  private readonly router = inject(Router);
  readonly user = signal<Me | null | undefined>(undefined);

  constructor() {
    // A session that ends while the console is open (expired, logged out elsewhere): back to the login page. Not
    // before the first answer: the route guards send a stranger to the login page (keeping ?next) themselves.
    onUnauthorized(() => {
      if (!this.user()) return;
      this.user.set(null);
      void this.router.navigateByUrl('/login');
    });
  }

  /** Asks the server once; later calls reuse the answer. */
  async known(): Promise<Me | null> {
    const current = this.user();
    if (current !== undefined) return current;
    try {
      this.user.set(await auth.me());
    } catch {
      this.user.set(null);
    }
    return this.user() ?? null;
  }
  async login(email: string, password: string) {
    this.user.set(await auth.login(email, password));
  }
  async signup(email: string, password: string) {
    this.user.set(await auth.signup(email, password));
  }
  /** Ends the session and reloads, so nothing of this account stays in memory. */
  async logout(then = '/login') {
    await auth.logout().catch(() => undefined);
    window.location.assign(then);
  }
}
