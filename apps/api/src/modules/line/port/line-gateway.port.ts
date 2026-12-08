import type { Account, Group, LoginState } from '#modules/line/model/account.js';

/** The owner's LINE account, reached through the LINEJS CLI (or the fake). */
export abstract class LineGateway {
  abstract account(): Promise<Account>;
  abstract startLogin(): LoginState;
  abstract loginState(): LoginState;
  abstract cancelLogin(): void;
  abstract logout(): Promise<void>;
  abstract groups(): Promise<Group[]>;
  /** Confirms the saved session still works; throws SessionError (why it does not) otherwise. */
  abstract verify(): Promise<void>;
  /** Returns LINE's message ID. BeforeSendError = not sent; any other error = outcome unknown. */
  abstract send(groupId: string, text: string): Promise<string>;
}
