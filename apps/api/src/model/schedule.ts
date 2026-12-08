export type Target = { groupId: string; groupName: string; message: string };
export type ScheduleInput = { name: string; time: string; days: number[]; enabled: boolean; targets: Target[] };
export type Schedule = ScheduleInput & { id: number; updatedAt: string };
export type ScheduleView = Schedule & { nextRun: string | null };

export const limits = { name: 80, message: 5000, targets: 50 } as const;
/** Minutes after the set time in which a missed round (server asleep or restarting) still goes out. */
export const graceMinutes = 15;

export class InvalidSchedule extends Error {}

const groupId = /^c[0-9a-f]{32}$/;
export function isGroupId(value: unknown): value is string {
  return typeof value === 'string' && groupId.test(value);
}

/** Checks and normalises what the console sends; throws InvalidSchedule with a Thai reason. */
export function readSchedule(value: unknown): ScheduleInput {
  const input = record(value);
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!name || name.length > limits.name) throw new InvalidSchedule('ตั้งชื่อรอบ 1–' + limits.name + ' ตัวอักษร');
  const time = typeof input.time === 'string' ? input.time : '';
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new InvalidSchedule('เวลาต้องอยู่ในรูปแบบ HH:MM');
  const days = Array.isArray(input.days) ? [...new Set(input.days)].sort() : [];
  if (!days.length || !days.every(d => Number.isInteger(d) && d >= 0 && d <= 6)) throw new InvalidSchedule('เลือกวันที่จะส่งอย่างน้อย 1 วัน');
  if (typeof input.enabled !== 'boolean') throw new InvalidSchedule('ระบุว่าเปิดหรือปิดรอบนี้');
  const targets = Array.isArray(input.targets) ? input.targets.map(readTarget) : [];
  if (!targets.length || targets.length > limits.targets) throw new InvalidSchedule('เลือกกลุ่มปลายทาง 1–' + limits.targets + ' กลุ่ม');
  if (new Set(targets.map(t => t.groupId)).size !== targets.length) throw new InvalidSchedule('เลือกกลุ่มเดียวกันซ้ำในรอบเดียวไม่ได้');
  return { name, time, days: days as number[], enabled: input.enabled, targets };
}
function readTarget(value: unknown): Target {
  const t = record(value);
  if (!isGroupId(t.groupId)) throw new InvalidSchedule('รหัสกลุ่ม LINE ไม่ถูกต้อง');
  const groupName = typeof t.groupName === 'string' ? t.groupName.trim().slice(0, 200) : '';
  const message = typeof t.message === 'string' ? t.message.replace(/\r\n/g, '\n') : '';
  if (!message.trim() || message.length > limits.message) {
    throw new InvalidSchedule('ข้อความของกลุ่ม ' + (groupName || t.groupId) + ' ต้องมี 1–' + limits.message + ' ตัวอักษร');
  }
  return { groupId: t.groupId, groupName, message };
}
function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

const thaiDate = new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'long', year: 'numeric' });
const thaiWeekday = new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', weekday: 'long' });
export const placeholders = ['เลขที่', 'วันที่', 'วัน', 'เวลา', 'รอบ', 'กลุ่ม'] as const;
/** Ticket number unique per round occurrence and group position, e.g. TK-20261208-0800-1-03. */
export function ticket(scheduleId: number | null, date: string, time: string, position: number) {
  return ['TK', date.replaceAll('-', ''), time.replace(':', ''), scheduleId ?? 'M', String(position + 1).padStart(2, '0')].join('-');
}
/** Fills {เลขที่} {วันที่} {วัน} {เวลา} {รอบ} {กลุ่ม}; anything else stays as typed. */
export function render(message: string, at: { date: string; time: string; schedule: string; group: string; ticket: string }) {
  const day = new Date(at.date + 'T12:00:00+07:00');
  const values: Record<string, string> = {
    'เลขที่': at.ticket, 'วันที่': thaiDate.format(day), 'วัน': thaiWeekday.format(day), 'เวลา': at.time, 'รอบ': at.schedule, 'กลุ่ม': at.group,
  };
  return message.replace(/\{(เลขที่|วันที่|วัน|เวลา|รอบ|กลุ่ม)\}/g, (_, key: string) => values[key]);
}

const bangkok = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
/** Bangkok calendar date and time for an instant. */
export function bangkokParts(now: Date) {
  const p = Object.fromEntries(bangkok.formatToParts(now).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}
export function weekday(date: string) { return new Date(date + 'T12:00:00+07:00').getUTCDay(); }
export function instant(date: string, time: string) { return new Date(`${date}T${time}:00+07:00`); }
function addDays(date: string, n: number) {
  return bangkokParts(new Date(instant(date, '12:00').getTime() + n * 86_400_000)).date;
}

export type Due = { date: string; time: string; runKey: string };
/** The round occurrence that should go out now, if any (within the grace window and set before it was due). */
export function dueOccurrence(s: Schedule, now: Date): Due | null {
  if (!s.enabled) return null;
  const today = bangkokParts(now).date;
  for (const date of [today, addDays(today, -1)]) {
    if (!s.days.includes(weekday(date))) continue;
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
  '📋 แจ้งเคส {เลขที่}',
  'กลุ่ม: {กลุ่ม}',
  'รอบ: {รอบ} · {วัน}ที่ {วันที่} เวลา {เวลา} น.',
  '',
  'รายการเคส',
  '1. (ยังไม่มีเคส · ข้อความทดสอบ)',
  '',
  'สถานะ: รอดำเนินการ',
].join('\n');
