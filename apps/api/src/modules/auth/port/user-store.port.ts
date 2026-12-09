import type { User } from '#modules/auth/model/session.js';

/** Accounts people log in with. */
export abstract class UserStore {
  /** Creates the account, or returns null when the e-mail is already taken (decided by the unique key). */
  abstract create(email: string, passwordHash: string): Promise<User | null>;
  abstract byId(id: number): Promise<User | null>;
  abstract withPassword(email: string): Promise<{ user: User; passwordHash: string } | null>;
}
