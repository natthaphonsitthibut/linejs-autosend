import type {
  AccountStatusResponse as AccountStatus,
  GroupResponse as Group,
  LineAccountResponse as LineAccount,
  LoginStateResponse as LoginState,
  SessionEventResponse as SessionEvent,
  SessionStateResponse as SessionState,
} from '../../api/src/modules/line/dto/line.response';
import type { AcknowledgementsResponse, OaChannelResponse } from '../../api/src/modules/oa/dto/oa.response';
import type { DeliveryResponse as Delivery } from '../../api/src/modules/schedule/dto/delivery.response';
import type {
  ScheduleResponse as ScheduleView,
  SettingsResponse as Settings,
} from '../../api/src/modules/schedule/dto/schedule.response';
import type { ScheduleInput, Target } from '../../api/src/modules/schedule/model/schedule';
import type {
  InvitationListItem as PendingInvitation,
  InvitationResponse as Invitation,
  MemberResponse as Member,
  NewInvitationResponse as NewInvitation,
  WorkspaceResponse as Team,
} from '../../api/src/modules/workspace/dto/workspace.response';

/** One person acknowledging one case in a LINE group (pressed under the OA's case card). */
type Acknowledgement = AcknowledgementsResponse[number];

// The API's response schemas (zod, checked by its HTTP tests) are the console's types.
export type {
  Acknowledgement,
  AccountStatus,
  Delivery,
  Group,
  Invitation,
  LineAccount,
  LoginState,
  Member,
  NewInvitation,
  PendingInvitation,
  ScheduleInput,
  ScheduleView,
  SessionEvent,
  SessionState,
  Settings,
  Target,
  Team,
};

export class ApiError extends Error {}
/** The session is missing or expired (401): the console sends the owner to the login page. */
export class AuthRequiredError extends ApiError {}

let unauthorized: (() => void) | null = null;
/** Called on every 401 from an API call (set once by the auth store). */
export function onUnauthorized(handler: () => void) {
  unauthorized = handler;
}

async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      cache: 'no-store',
      ...(body === undefined
        ? {}
        : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError('ไม่สามารถติดต่อเซิร์ฟเวอร์ได้');
  }
  if (res.status === 401 && !url.startsWith('/api/auth/')) {
    unauthorized?.();
    throw new AuthRequiredError('โปรดเข้าสู่ระบบ');
  }
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: { message?: unknown } } | null;
    throw new ApiError(
      typeof data?.error?.message === 'string' ? data.error.message : `ดำเนินการไม่สำเร็จ (${res.status})`,
    );
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

const target = ({ groupId, groupName, message }: Target): Target => ({ groupId, groupName, message });

let team: number | null = null;
/** The team the console works in: every team API call below goes to /api/w/<team>/… (set by the team store). */
export function useTeam(id: number | null) {
  team = id;
}
/** A path in the current team's API. */
const w = (path: string) => `/api/w/${String(team ?? 0)}${path}`;
/** The current team's live change feed. */
export const eventsUrl = () => w('/events');
/** A path of one of the current team's LINE accounts. */
const a = (id: number, path = '') => w(`/line/accounts/${id}${path}`);
/** A team's OA as its owner sees it (never the secret or the token). */
export type OaChannel = NonNullable<OaChannelResponse['channel']>;

export interface Me {
  email: string;
}
export const auth = {
  me: () => call<Me>('GET', '/api/auth/me'),
  signup: (email: string, password: string) => call<Me>('POST', '/api/auth/signup', { email, password }),
  login: (email: string, password: string) => call<Me>('POST', '/api/auth/login', { email, password }),
  logout: () => call<undefined>('POST', '/api/auth/logout'),
};

export const api = {
  settings: () => call<Settings>('GET', '/api/settings'),
  lineAccounts: () => call<LineAccount[]>('GET', w('/line/accounts')),
  createAccount: (name?: string) => call<LineAccount>('POST', w('/line/accounts'), name ? { name } : {}),
  removeAccount: (id: number) => call<undefined>('DELETE', a(id)),
  account: (id: number) => call<AccountStatus>('GET', a(id, '/status')),
  startLogin: (id: number) => call<LoginState>('POST', a(id, '/login')),
  loginState: (id: number) => call<LoginState>('GET', a(id, '/login')),
  cancelLogin: (id: number) => call<undefined>('POST', a(id, '/login/cancel')),
  logout: (id: number) => call<undefined>('POST', a(id, '/logout')),
  groups: (id: number) => call<Group[]>('GET', a(id, '/groups')),
  checkSession: (id: number) => call<SessionState>('POST', a(id, '/check')),
  sessions: (id: number) => call<SessionEvent[]>('GET', a(id, '/sessions')),
  oa: () => call<OaChannelResponse>('GET', w('/oa')),
  saveOa: (settings: { name: string; channelSecret?: string; accessToken?: string }) =>
    call<OaChannelResponse>('PUT', w('/oa'), settings),
  removeOa: () => call<undefined>('DELETE', w('/oa')),
  schedules: () => call<ScheduleView[]>('GET', w('/schedules')),
  create: (s: ScheduleInput) => call<ScheduleView>('POST', w('/schedules'), s),
  update: (id: number, s: ScheduleInput) => call<ScheduleView>('PUT', w(`/schedules/${id}`), s),
  remove: (id: number) => call<undefined>('DELETE', w(`/schedules/${id}`)),
  sendNow: (id: number) => call<{ groups: number }>('POST', w(`/schedules/${id}/send`)),
  // Only the target's own fields: the editor's draft carries UI state the API's allow-list rejects.
  testSend: (t: Target, scheduleName: string, lineAccountId: number | null) =>
    call<{ groups: number }>('POST', w('/test-send'), { ...target(t), scheduleName, lineAccountId }),
  preview: (t: Target, scheduleName: string, time: string) =>
    call<{ text: string }>('POST', '/api/preview', { ...target(t), scheduleName, time }),
  history: () => call<Delivery[]>('GET', w('/deliveries')),
  resend: (id: number) => call<{ groups: number }>('POST', w(`/deliveries/${id}/resend`)),
  /** The owner looked in the group: did the unconfirmed message arrive? */
  check: (id: number, arrived: boolean) => call<Delivery>('POST', w(`/deliveries/${id}/check`), { arrived }),
  acknowledgements: () => call<Acknowledgement[]>('GET', w('/oa/acknowledgements')),
};

/** Teams, their members and invitations. */
export const teams = {
  list: () => call<Team[]>('GET', '/api/workspaces'),
  create: (name: string) => call<Team>('POST', '/api/workspaces', { name }),
  restore: (id: number) => call<undefined>('POST', `/api/workspaces/${id}/restore`),
  rename: (id: number, name: string) => call<Team>('PUT', `/api/w/${id}`, { name }),
  remove: (id: number) => call<undefined>('DELETE', `/api/w/${id}`),
  members: (id: number) => call<Member[]>('GET', `/api/w/${id}/members`),
  setRole: (id: number, userId: number, role: Member['role']) =>
    call<unknown>('PUT', `/api/w/${id}/members/${userId}`, { role }),
  removeMember: (id: number, userId: number) => call<undefined>('DELETE', `/api/w/${id}/members/${userId}`),
  transfer: (id: number, userId: number) => call<undefined>('POST', `/api/w/${id}/transfer`, { userId }),
  invitations: (id: number) => call<PendingInvitation[]>('GET', `/api/w/${id}/invitations`),
  invite: (id: number, email: string, role: PendingInvitation['role']) =>
    call<NewInvitation>('POST', `/api/w/${id}/invitations`, { email, role }),
  revoke: (id: number, invitationId: number) =>
    call<undefined>('DELETE', `/api/w/${id}/invitations/${invitationId}`),
  invitation: (token: string) => call<Invitation>('GET', `/api/invitations/${encodeURIComponent(token)}`),
  accept: (token: string) =>
    call<{ workspaceId: number }>('POST', `/api/invitations/${encodeURIComponent(token)}/accept`),
};
export const roleLabel: Record<Member['role'], string> = {
  owner: 'เจ้าของ',
  editor: 'ผู้แก้ไข',
  viewer: 'ผู้ดู',
};

/** Monday-first, as people read a week in Thailand. Values are JS weekdays (0 = Sunday). */
export const week = [
  { day: 1, short: 'จ', long: 'จันทร์' },
  { day: 2, short: 'อ', long: 'อังคาร' },
  { day: 3, short: 'พ', long: 'พุธ' },
  { day: 4, short: 'พฤ', long: 'พฤหัสบดี' },
  { day: 5, short: 'ศ', long: 'ศุกร์' },
  { day: 6, short: 'ส', long: 'เสาร์' },
  { day: 0, short: 'อา', long: 'อาทิตย์' },
];
export function daysLabel(days: number[]) {
  const set = new Set(days);
  if (set.size === 7) return 'ทุกวัน';
  if (set.size === 5 && [1, 2, 3, 4, 5].every((d) => set.has(d))) return 'วันจันทร์–วันศุกร์';
  if (set.size === 2 && set.has(0) && set.has(6)) return 'วันเสาร์–วันอาทิตย์';
  return week
    .filter((w) => set.has(w.day))
    .map((w) => 'วัน' + w.long)
    .join(' ');
}
const day = new Intl.DateTimeFormat('th-TH', {
  timeZone: 'Asia/Bangkok',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});
const date = new Intl.DateTimeFormat('th-TH', {
  timeZone: 'Asia/Bangkok',
  day: 'numeric',
  month: 'short',
  year: '2-digit',
});
const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Bangkok',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const onceDay = new Intl.DateTimeFormat('th-TH', {
  timeZone: 'Asia/Bangkok',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: '2-digit',
});
const clockSec = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Bangkok',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});
/** "พ. 9 ธ.ค." and "08:30" for the next run. */
export const formatWhen = (iso: string) => ({
  day: day.format(new Date(iso)),
  time: clock.format(new Date(iso)),
});
/** "ศ. 18 ธ.ค. 69" for a one-time round's date (YYYY-MM-DD, Bangkok). */
export const formatDate = (date: string) => onceDay.format(new Date(date + 'T12:00:00+07:00'));
/** "8 ธ.ค. 69" and "14:37:41" for history rows. */
export const formatStamp = (iso: string) => ({
  date: date.format(new Date(iso)),
  time: clockSec.format(new Date(iso)),
});
export const sessionEventLabel: Record<SessionEvent['kind'], string> = {
  connected: 'เชื่อมต่อสำเร็จ',
  lost: 'การเชื่อมต่อหลุด',
  disconnected: 'ยกเลิกการเชื่อมต่อ',
};
export const statusLabel: Record<Delivery['status'], string> = {
  sending: 'กำลังส่ง',
  sent: 'ส่งสำเร็จ',
  failed: 'ส่งไม่สำเร็จ',
  unknown: 'รอตรวจสอบ',
};
