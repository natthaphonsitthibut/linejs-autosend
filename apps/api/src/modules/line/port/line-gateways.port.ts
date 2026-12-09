import type { LineGateway } from './line-gateway.port.js';

/** One LINE gateway per account, each over its own session file. */
export abstract class LineGateways {
  /** The account's gateway (made once, then reused: calls to one account run one at a time). */
  abstract for(accountId: number): LineGateway;
  /** Logs the account out and deletes its session files. */
  abstract forget(accountId: number): Promise<void>;
  /** Moves the session saved before accounts existed to this account, when it has none yet. */
  abstract adoptLegacy(accountId: number): Promise<boolean>;
}
