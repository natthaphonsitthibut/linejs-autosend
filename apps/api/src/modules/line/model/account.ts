export interface Account {
  loggedIn: boolean;
  displayName: string | null;
  pictureUrl: string | null;
}
export interface Group {
  id: string;
  name: string;
}
export type LoginState =
  | { step: 'idle' }
  | { step: 'starting' }
  | { step: 'scan'; qr: boolean[][]; url: string; expiresAt: string }
  | { step: 'pin'; pin: string; expiresAt: string }
  | { step: 'done'; displayName: string | null }
  | { step: 'failed'; reason: string };

const groupId = /^c[0-9a-f]{32}$/;
/** LINE group chat IDs: "c" and 32 hex digits. */
export function isGroupId(value: unknown): value is string {
  return typeof value === 'string' && groupId.test(value);
}
