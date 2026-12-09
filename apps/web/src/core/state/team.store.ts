import { computed, Injectable, signal } from '@angular/core';
import { type Team, teams, useTeam } from '@core/api/api.client';

const storageKey = 'team';

/**
 * The person's teams and the one the console works in (kept in this browser). Changing team reloads the page, so
 * nothing of the other team stays in memory.
 */
@Injectable({ providedIn: 'root' })
export class TeamStore {
  readonly list = signal<Team[] | null>(null);
  private readonly chosen = signal<number | null>(null);
  readonly current = computed(() => this.list()?.find((t) => t.id === this.chosen() && !t.deletedAt) ?? null);
  readonly role = computed(() => this.current()?.role ?? null);
  /** Owners and editors change rounds and send; viewers only read. */
  readonly canEdit = computed(() => this.role() === 'owner' || this.role() === 'editor');
  readonly isOwner = computed(() => this.role() === 'owner');
  readonly live = computed(() => this.list()?.filter((t) => !t.deletedAt) ?? []);
  readonly deleted = computed(() => this.list()?.filter((t) => t.deletedAt) ?? []);
  private loading: Promise<Team | null> | undefined;

  /** Asks the server once; later calls reuse the answer. The team in use: the one chosen here before, else the first. */
  known(): Promise<Team | null> {
    this.loading ??= this.refresh();
    return this.loading;
  }
  async refresh(): Promise<Team | null> {
    try {
      const list = await teams.list();
      this.list.set(list);
      const live = list.filter((t) => !t.deletedAt);
      const saved = Number(localStorage.getItem(storageKey));
      const pick = live.find((t) => t.id === saved) ?? live[0] ?? null;
      const before = this.chosen();
      this.chosen.set(pick?.id ?? null);
      useTeam(pick?.id ?? null);
      // Removed from the team in use (or it was deleted) while the console was open: start over elsewhere.
      if (before !== null && pick?.id !== before) window.location.assign(pick ? '/rounds' : '/teams');
      return pick;
    } catch {
      // Not logged in (yet): ask again next time.
      this.loading = undefined;
      this.list.set(null);
      return null;
    }
  }
  /** Works in another team from now on (reloads the console). */
  choose(id: number, page = '/rounds') {
    localStorage.setItem(storageKey, String(id));
    window.location.assign(page);
  }
}
