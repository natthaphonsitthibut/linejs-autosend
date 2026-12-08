import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { NgIcon } from '@ng-icons/core';
import { icons } from './icons';
import { api, ApiError, Group, ScheduleInput, ScheduleView, Target, week } from './api';

type Draft = Target & { preview: string | null; confirming: boolean; note: string };

/** Create or edit one round: name, time, days, groups and each group's message. */
@Component({
  selector: 'app-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgIcon],
  viewProviders: [icons],
  templateUrl: './editor.html',
})
export class Editor {
  readonly schedule = input<ScheduleView | null>(null);
  readonly groups = input.required<Group[]>();
  readonly groupsError = input('');
  readonly loggedIn = input(false);
  readonly placeholders = input.required<string[]>();
  readonly defaultMessage = input.required<string>();
  readonly saved = output<ScheduleView>();
  readonly closed = output<void>();
  readonly reloadGroups = output<void>();
  readonly sent = output<string>();

  readonly week = week;
  readonly name = signal('');
  readonly time = signal('08:00');
  readonly days = signal<number[]>([1, 2, 3, 4, 5]);
  readonly enabled = signal(true);
  readonly targets = signal<Draft[]>([]);
  readonly pick = signal('');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly available = computed(() => {
    const used = new Set(this.targets().map(t => t.groupId));
    return this.groups().filter(g => !used.has(g.id));
  });

  ngOnInit() {
    const s = this.schedule();
    if (!s) return;
    this.name.set(s.name); this.time.set(s.time); this.days.set([...s.days]); this.enabled.set(s.enabled);
    this.targets.set(s.targets.map(t => ({ ...t, preview: null, confirming: false, note: '' })));
  }

  toggleDay(day: number) {
    this.days.update(ds => (ds.includes(day) ? ds.filter(d => d !== day) : [...ds, day]));
  }
  setDays(days: number[]) { this.days.set(days); }
  hasDay(day: number) { return this.days().includes(day); }
  togglePreview(i: number) { if (this.targets()[i].preview) this.edit(i, { preview: null }); else void this.preview(i); }

  addGroup() {
    const g = this.groups().find(x => x.id === this.pick());
    if (!g) return;
    this.targets.update(ts => [...ts, { groupId: g.id, groupName: g.name, message: this.defaultMessage(), preview: null, confirming: false, note: '' }]);
    this.pick.set('');
  }
  addAll() {
    const fresh = this.available().map(g => ({ groupId: g.id, groupName: g.name, message: this.defaultMessage(), preview: null, confirming: false, note: '' }));
    this.targets.update(ts => [...ts, ...fresh]);
  }
  removeGroup(i: number) { this.targets.update(ts => ts.filter((_, j) => j !== i)); }
  edit(i: number, change: Partial<Draft>) { this.targets.update(ts => ts.map((t, j) => (j === i ? { ...t, ...change } : t))); }
  insert(i: number, area: HTMLTextAreaElement, key: string) {
    const token = '{' + key + '}';
    const start = area.selectionStart ?? area.value.length;
    const end = area.selectionEnd ?? start;
    const message = area.value.slice(0, start) + token + area.value.slice(end);
    this.edit(i, { message, preview: null });
    queueMicrotask(() => { area.focus(); area.setSelectionRange(start + token.length, start + token.length); });
  }
  copyToAll(i: number) {
    const message = this.targets()[i].message;
    this.targets.update(ts => ts.map(t => ({ ...t, message, preview: null })));
  }

  async preview(i: number) {
    const t = this.targets()[i];
    try { this.edit(i, { preview: (await api.preview(t, this.name() || 'รอบการส่ง', this.time())).text, note: '' }); }
    catch (e) { this.edit(i, { note: message(e) }); }
  }
  async testSend(i: number) {
    const t = this.targets()[i];
    this.edit(i, { confirming: false, note: '' });
    try { await api.testSend(t, this.name() || 'การส่งทดสอบ'); this.sent.emit(t.groupName || t.groupId); }
    catch (e) { this.edit(i, { note: message(e) }); }
  }

  async save() {
    if (this.busy()) return;
    const input: ScheduleInput = {
      name: this.name().trim(), time: this.time(), days: this.days(), enabled: this.enabled(),
      targets: this.targets().map(({ groupId, groupName, message }) => ({ groupId, groupName, message })),
    };
    this.busy.set(true); this.error.set('');
    try {
      const s = this.schedule();
      this.saved.emit(s ? await api.update(s.id, input) : await api.create(input));
    } catch (e) { this.error.set(message(e)); }
    finally { this.busy.set(false); }
  }
}
const message = (e: unknown) => (e instanceof ApiError ? e.message : 'ดำเนินการไม่สำเร็จ');
