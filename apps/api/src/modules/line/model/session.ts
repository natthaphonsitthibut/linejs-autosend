/** What the console shows about the saved LINE session (checked in the background). */
export interface SessionState {
  state: 'ok' | 'expired' | 'unchecked';
  checkedAt: string | null;
}
