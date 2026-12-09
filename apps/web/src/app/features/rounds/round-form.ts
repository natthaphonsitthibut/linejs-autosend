import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
  type OnInit,
} from '@angular/core';
import { NgIcon } from '@ng-icons/core';
import { HlmAlert } from '@spartan-ng/helm/alert';
import { HlmButton } from '@spartan-ng/helm/button';
import { provideBrnCalendarI18n } from '@spartan-ng/brain/calendar';
import { HlmCard } from '@spartan-ng/helm/card';
import { HlmDatePickerImports } from '@spartan-ng/helm/date-picker';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmLabel } from '@spartan-ng/helm/label';
import { HlmSwitch } from '@spartan-ng/helm/switch';
import { HlmTextarea } from '@spartan-ng/helm/textarea';
import { HlmToggleGroupImports } from '@spartan-ng/helm/toggle-group';
import { icons } from '@core/ui/icons';
import { GroupCombobox } from '@features/rounds/ui/group-combobox';
import { TimePicker } from '@features/rounds/ui/time-picker';
import { RoundsStore } from '@features/rounds/data/rounds.store';
import {
  ApiError,
  type Group,
  type ScheduleInput,
  type ScheduleView,
  type Target,
  week,
} from '@core/api/api.client';

type Draft = Target & { preview: string | null; confirming: boolean; note: string };

const thaiMonths = Array.from({ length: 12 }, (_, m) =>
  new Intl.DateTimeFormat('th-TH', { month: 'long' }).format(new Date(2026, m, 1)),
) as [string, string, string, string, string, string, string, string, string, string, string, string];
const thaiWeekdays = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
const thaiWeekdayNames = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
/** The calendar in Thai: Thai month names, Buddhist-era years, weeks from Monday (as the day picker). */
const thaiCalendar = {
  formatWeekdayName: (i: number) => thaiWeekdays[i] ?? '',
  labelWeekday: (i: number) => 'วัน' + (thaiWeekdayNames[i] ?? ''),
  formatHeader: (month: number, year: number) => `${thaiMonths[month] ?? ''} ${year + 543}`,
  formatYear: (year: number) => String(year + 543),
  formatMonth: (month: number) => thaiMonths[month] ?? '',
  labelPrevious: () => 'เดือนก่อนหน้า',
  labelNext: () => 'เดือนถัดไป',
  months: () => thaiMonths,
  firstDayOfWeek: () => 1 as const,
};
/** YYYY-MM-DD of a calendar day (the picker's local midnight) and back. */
const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fromIsoDay = (s: string) => {
  const [y = 0, m = 1, d = 1] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const longDate = new Intl.DateTimeFormat('th-TH', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

/** Create or edit one round: name, time, days, groups and each group's message. */
@Component({
  selector: 'app-round-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgIcon,
    TimePicker,
    GroupCombobox,
    HlmButton,
    HlmInput,
    HlmLabel,
    HlmTextarea,
    HlmSwitch,
    HlmToggleGroupImports,
    HlmDatePickerImports,
    HlmAlert,
    HlmCard,
  ],
  viewProviders: [icons],
  providers: [provideBrnCalendarI18n(thaiCalendar)],
  templateUrl: './round-form.html',
})
export class RoundForm implements OnInit {
  private readonly rounds = inject(RoundsStore);
  readonly schedule = input<ScheduleView | null>(null);
  readonly groups = input.required<Group[]>();
  readonly groupsError = input('');
  readonly groupsLoading = input(false);
  readonly loggedIn = input(false);
  /** The team's LINE accounts: with more than one, the round picks the one it sends from. */
  readonly accounts = input<{ id: number; name: string }[]>([]);
  readonly senderChange = output<number | null>();
  readonly placeholders = input.required<string[]>();
  readonly defaultMessage = input.required<string>();
  readonly saved = output<ScheduleView>();
  readonly closed = output();
  readonly reloadGroups = output();
  readonly sent = output<string>();

  readonly week = week;
  readonly quickTimes = ['08:00', '09:00', '12:00', '14:00', '17:00'];
  readonly name = signal('');
  readonly time = signal('08:00');
  /** weekly: on the chosen weekdays · once: on `date` only. */
  readonly kind = signal<'weekly' | 'once'>('weekly');
  readonly date = signal<string | null>(null);
  readonly days = signal<number[]>([1, 2, 3, 4, 5]);
  /** The date as the picker holds it, and the first day it offers (today). */
  readonly pickedDate = computed(() => {
    const d = this.date();
    return d ? fromIsoDay(d) : undefined;
  });
  readonly today = new Date(new Date().setHours(0, 0, 0, 0));
  readonly formatLongDate = (d: Date) => longDate.format(d);
  readonly enabled = signal(true);
  /** The account the round sends from; null: the team's first. */
  readonly sender = signal<number | null>(null);
  /** The toggle's value: the chosen account, else the team's first. */
  readonly senderValue = computed(() => String(this.sender() ?? this.accounts()[0]?.id ?? ''));
  readonly targets = signal<Draft[]>([]);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly pickedIds = computed(() => this.targets().map((t) => t.groupId));

  ngOnInit() {
    const s = this.schedule();
    if (!s) return;
    this.name.set(s.name);
    this.time.set(s.time);
    this.kind.set(s.kind);
    this.date.set(s.date);
    if (s.kind === 'weekly') this.days.set([...s.days]);
    this.enabled.set(s.enabled);
    this.sender.set(s.lineAccountId);
    this.targets.set(s.targets.map((t) => ({ ...t, preview: null, confirming: false, note: '' })));
  }

  pickSender(value: unknown) {
    const id = Number(value);
    if (!Number.isInteger(id) || id <= 0) return;
    this.sender.set(id);
    this.senderChange.emit(id);
  }
  setDate(d: Date | null) {
    this.date.set(d ? isoDay(d) : null);
  }
  setDays(days: number[]) {
    this.days.set(days);
  }
  togglePreview(i: number) {
    if (this.targets()[i]?.preview) this.edit(i, { preview: null });
    else void this.preview(i);
  }

  private draft(g: Group): Draft {
    return {
      groupId: g.id,
      groupName: g.name,
      message: this.defaultMessage(),
      preview: null,
      confirming: false,
      note: '',
    };
  }
  /** From the combobox: add the group, or take it out if it is already in the round. */
  toggleGroup(g: Group) {
    this.targets.update((ts) =>
      ts.some((t) => t.groupId === g.id) ? ts.filter((t) => t.groupId !== g.id) : [...ts, this.draft(g)],
    );
  }
  addGroups(gs: Group[]) {
    const used = new Set(this.targets().map((t) => t.groupId));
    this.targets.update((ts) => [...ts, ...gs.filter((g) => !used.has(g.id)).map((g) => this.draft(g))]);
  }
  removeGroup(i: number) {
    this.targets.update((ts) => ts.filter((_, j) => j !== i));
  }
  edit(i: number, change: Partial<Draft>) {
    this.targets.update((ts) => ts.map((t, j) => (j === i ? { ...t, ...change } : t)));
  }
  insert(i: number, area: HTMLTextAreaElement, key: string) {
    const token = '{' + key + '}';
    const start = area.selectionStart;
    const end = area.selectionEnd;
    const message = area.value.slice(0, start) + token + area.value.slice(end);
    this.edit(i, { message, preview: null });
    queueMicrotask(() => {
      area.focus();
      area.setSelectionRange(start + token.length, start + token.length);
    });
  }
  copyToAll(i: number) {
    const message = this.targets()[i]?.message;
    if (message === undefined) return;
    this.targets.update((ts) => ts.map((t) => ({ ...t, message, preview: null })));
  }

  async preview(i: number) {
    const t = this.targets()[i];
    if (!t) return;
    try {
      this.edit(i, {
        preview: await this.rounds.preview(t, this.name() || 'รอบการส่ง', this.time()),
        note: '',
      });
    } catch (e) {
      this.edit(i, { note: message(e) });
    }
  }
  async testSend(i: number) {
    const t = this.targets()[i];
    if (!t) return;
    this.edit(i, { confirming: false, note: '' });
    try {
      await this.rounds.testSend(t, this.name() || 'การส่งทดสอบ', this.sender());
      this.sent.emit(t.groupName || t.groupId);
    } catch (e) {
      this.edit(i, { note: message(e) });
    }
  }

  async save() {
    if (this.busy()) return;
    const once = this.kind() === 'once';
    const input: ScheduleInput = {
      name: this.name().trim(),
      kind: this.kind(),
      date: once ? this.date() : null,
      time: this.time(),
      days: once ? [] : this.days(),
      enabled: this.enabled(),
      targets: this.targets().map(({ groupId, groupName, message }) => ({ groupId, groupName, message })),
      lineAccountId: this.sender(),
    };
    this.busy.set(true);
    this.error.set('');
    try {
      const s = this.schedule();
      this.saved.emit(await this.rounds.save(s?.id ?? null, input));
    } catch (e) {
      this.error.set(message(e));
    } finally {
      this.busy.set(false);
    }
  }
}
const message = (e: unknown) => (e instanceof ApiError ? e.message : 'ดำเนินการไม่สำเร็จ');
