import { InvalidMessage } from '#modules/schedule/model/schedule.errors.js';
import { isGroupId, limits, type Target } from '#modules/schedule/model/schedule.js';

/** One group and its message, from the editor (test send and preview). Throws InvalidMessage. */
export function readMessageTarget(body: unknown): Target {
  const b = record(body);
  const message = typeof b.message === 'string' ? b.message : '';
  if (!isGroupId(b.groupId)) throw new InvalidMessage('กรุณาเลือกกลุ่มปลายทาง');
  if (!message.trim() || message.length > limits.message)
    throw new InvalidMessage('กรุณาระบุข้อความ ความยาวไม่เกิน 5,000 ตัวอักษร');
  return {
    groupId: b.groupId,
    groupName: typeof b.groupName === 'string' ? b.groupName.slice(0, 200) : '',
    message,
  };
}
/** The round name the editor shows next to a test send or preview, if any. */
export function readScheduleName(body: unknown): string | null {
  const name = record(body).scheduleName;
  return typeof name === 'string' && name.trim() ? name.trim().slice(0, limits.name) : null;
}
/** The round time typed in the editor (HH:MM), if any. */
export function readTime(body: unknown): string | null {
  const time = record(body).time;
  return typeof time === 'string' && /^\d\d:\d\d$/.test(time) ? time : null;
}
function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}
