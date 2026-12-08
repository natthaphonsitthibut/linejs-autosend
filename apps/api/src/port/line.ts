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

/** Raised when the message command never ran, so sending again cannot duplicate it. */
export class BeforeSendError extends Error {}

export abstract class LineGateway {
  abstract account(): Promise<Account>;
  abstract startLogin(): LoginState;
  abstract loginState(): LoginState;
  abstract cancelLogin(): void;
  abstract logout(): Promise<void>;
  abstract groups(): Promise<Group[]>;
  /** Confirms the saved session still works; throws BeforeSendError otherwise. */
  abstract verify(): Promise<void>;
  /** Returns LINE's message ID. BeforeSendError = not sent; any other error = outcome unknown. */
  abstract send(groupId: string, text: string): Promise<string>;
}
