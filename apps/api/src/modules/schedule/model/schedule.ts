export interface Target {
  groupId: string;
  groupName: string;
  message: string;
}
/** weekly: on the chosen weekdays, every week · once: on one date only. */
export type ScheduleKind = 'weekly' | 'once';
export interface ScheduleInput {
  name: string;
  kind: ScheduleKind;
  /** The one date (YYYY-MM-DD, Bangkok) of a `once` round; null for a weekly round. */
  date: string | null;
  time: string;
  /** Weekdays of a weekly round (0 = Sunday); empty for a `once` round. */
  days: number[];
  enabled: boolean;
  targets: Target[];
  /** The team's LINE account it sends from; null: the team's first account. */
  lineAccountId: number | null;
}
/** A saved round; `workspaceId` is the team it belongs to (never shown: the path names the team). */
export type Schedule = ScheduleInput & { id: number; workspaceId: number; updatedAt: string };
export type ScheduleView = Omit<Schedule, 'workspaceId'> & { nextRun: string | null };

/** Bounds the request DTOs enforce (and the database CHECKs back up). */
export const limits = { name: 80, message: 5000, targets: 50 } as const;
/** Minutes after the set time in which a missed round (server asleep or restarting) still goes out. */
export const graceMinutes = 15;

const groupId = /^c[0-9a-f]{32}$/;
export function isGroupId(value: unknown): value is string {
  return typeof value === 'string' && groupId.test(value);
}

const thaiDate = new Intl.DateTimeFormat('th-TH', {
  timeZone: 'Asia/Bangkok',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const thaiWeekday = new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', weekday: 'long' });
export const placeholders = ['เลขที่', 'วันที่', 'วัน', 'เวลา', 'รอบ', 'กลุ่ม'] as const;
type Placeholder = (typeof placeholders)[number];
/** Ticket number unique per round occurrence and group position, e.g. TK-20261208-0800-1-03. */
export function ticket(scheduleId: number | null, date: string, time: string, position: number) {
  return [
    'TK',
    date.replaceAll('-', ''),
    time.replace(':', ''),
    scheduleId ?? 'M',
    String(position + 1).padStart(2, '0'),
  ].join('-');
}
/** Fills {เลขที่} {วันที่} {วัน} {เวลา} {รอบ} {กลุ่ม}; anything else stays as typed. */
export function render(
  message: string,
  at: { date: string; time: string; schedule: string; group: string; ticket: string },
) {
  const day = new Date(at.date + 'T12:00:00+07:00');
  const values: Record<Placeholder, string> = {
    เลขที่: at.ticket,
    วันที่: thaiDate.format(day),
    วัน: thaiWeekday.format(day),
    เวลา: at.time,
    รอบ: at.schedule,
    กลุ่ม: at.group,
  };
  return message.replace(/\{(เลขที่|วันที่|วัน|เวลา|รอบ|กลุ่ม)\}/g, (_, key: Placeholder) => values[key]);
}

const bangkok = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Bangkok',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
/** Bangkok calendar date and time for an instant. */
export function bangkokParts(now: Date) {
  const parts = bangkok.formatToParts(now);
  const p = (type: Intl.DateTimeFormatPartTypes) => parts.find((x) => x.type === type)?.value ?? '';
  return { date: `${p('year')}-${p('month')}-${p('day')}`, time: `${p('hour')}:${p('minute')}` };
}
export function weekday(date: string) {
  return new Date(date + 'T12:00:00+07:00').getUTCDay();
}
export function instant(date: string, time: string) {
  return new Date(`${date}T${time}:00+07:00`);
}
function addDays(date: string, n: number) {
  return bangkokParts(new Date(instant(date, '12:00').getTime() + n * 86_400_000)).date;
}

export interface Due {
  date: string;
  time: string;
  runKey: string;
}
/** Whether the round goes out on this Bangkok date. */
function runsOn(s: Pick<ScheduleInput, 'kind' | 'date' | 'days'>, date: string) {
  return s.kind === 'once' ? s.date === date : s.days.includes(weekday(date));
}
/** A one-time round switched on for a moment that has already passed: it could never go out. */
export function onceInThePast(s: ScheduleInput, now: Date) {
  return (
    s.kind === 'once' && s.enabled && s.date !== null && instant(s.date, s.time).getTime() <= now.getTime()
  );
}
/** The round occurrence that should go out now, if any (within the grace window and set before it was due). */
export function dueOccurrence(s: Schedule, now: Date): Due | null {
  if (!s.enabled) return null;
  const today = bangkokParts(now).date;
  for (const date of [today, addDays(today, -1)]) {
    if (!runsOn(s, date)) continue;
    const at = instant(date, s.time).getTime();
    const late = now.getTime() - at;
    if (late >= 0 && late < graceMinutes * 60_000 && Date.parse(s.updatedAt) < at) {
      return { date, time: s.time, runKey: runKey(s.id, date, s.time) };
    }
  }
  return null;
}
export function nextRun(s: Schedule, now: Date): Date | null {
  if (!s.enabled) return null;
  if (s.kind === 'once') {
    const at = s.date ? instant(s.date, s.time) : null;
    return at && at.getTime() > now.getTime() ? at : null;
  }
  const today = bangkokParts(now).date;
  for (let i = 0; i <= 7; i++) {
    const date = addDays(today, i);
    const at = instant(date, s.time);
    if (s.days.includes(weekday(date)) && at.getTime() > now.getTime()) return at;
  }
  return null;
}
export const runKey = (id: number, date: string, time: string) => `s${id}@${date}T${time}`;

/** Starting text for a newly added group: a case-notice ticket layout the owner can edit. */
export const defaultMessage = [
  'แจ้งเคส เลขที่ {เลขที่}',
  'เรียน {กลุ่ม}',
  '{รอบ} ประจำ{วัน}ที่ {วันที่} เวลา {เวลา} น.',
  '',
  'รายการเคส',
  '1. (ข้อความทดสอบ ยังไม่มีรายการเคส)',
  '',
  'สถานะ: รอดำเนินการ',
].join('\n');
