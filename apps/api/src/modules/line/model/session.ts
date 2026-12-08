/** Why a session check failed. `network` is temporary and never counts as a drop. */
export type SessionErrorKind = 'logged-out' | 'revoked' | 'network' | 'unknown';
export type LostReason = Exclude<SessionErrorKind, 'network'>;

/** What the console shows about the saved LINE session. */
export interface SessionState {
  /** ok · expired (dropped: reconnect) · unreachable (could not check, try later) · unchecked (no session) */
  state: 'ok' | 'expired' | 'unreachable' | 'unchecked';
  checkedAt: string | null;
  /** When the current connection or drop started (the latest event in the log). */
  since: string | null;
  /** Thai reason of the drop, when expired. */
  reason: string | null;
}

/** connected: a check passed after anything else · lost: LINE stopped accepting it · disconnected: the owner ended it */
export type SessionEventKind = 'connected' | 'lost' | 'disconnected';
export interface SessionEvent {
  id: number;
  kind: SessionEventKind;
  reasonKind: LostReason | null;
  detail: string | null;
  at: string;
}
export type NewSessionEvent = Omit<SessionEvent, 'id'>;
/** An event as the console lists it: the reason in Thai and, for an end, how long the connection lasted. */
export type SessionEventView = SessionEvent & {
  reason: string | null;
  durationMs: number | null;
  duration: string | null;
};

export const lostReasons: Record<LostReason, string> = {
  'logged-out': 'ถูกออกจากระบบจากแอป LINE',
  revoked: 'LINE ไม่ยอมรับการเชื่อมต่อ (ถูกเพิกถอนหรือหมดอายุ)',
  unknown: 'ตรวจสอบการเชื่อมต่อไม่สำเร็จ (ไม่ทราบสาเหตุ)',
};

/** "3 วัน 4 ชม. 0 นาที", "3 ชม. 10 นาที", "10 นาที", "น้อยกว่า 1 นาที". */
export function formatDuration(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return 'น้อยกว่า 1 นาที';
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const rest = minutes % 60;
  if (days) return `${days} วัน ${hours} ชม. ${rest} นาที`;
  if (hours) return `${hours} ชม. ${rest} นาที`;
  return `${rest} นาที`;
}

/** What may be stored about a failure: no URL, nothing token-like, at most 300 characters; blank = none. */
export function safeDetail(text: string | null): string | null {
  const clean = (text ?? '')
    .replace(/https?:\/\/\S+/g, '[url]')
    .replace(/[A-Za-z0-9+/=_.-]{32,}/g, '[…]')
    .trim()
    .slice(0, 300);
  return clean || null;
}

/**
 * Events newest first, with reasons and durations. Pass one more event than will be shown: an end's duration
 * needs the event before it (connected → the time between them; anything else → no duration).
 */
export function describeEvents(newestFirst: SessionEvent[], limit: number): SessionEventView[] {
  return newestFirst.slice(0, limit).map((e, i) => {
    const before = newestFirst[i + 1];
    const ends = e.kind !== 'connected' && before?.kind === 'connected';
    const durationMs = ends ? Date.parse(e.at) - Date.parse(before.at) : null;
    return {
      ...e,
      reason: e.reasonKind ? lostReasons[e.reasonKind] : null,
      durationMs,
      duration: durationMs === null ? null : formatDuration(durationMs),
    };
  });
}
