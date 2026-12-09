import { Injectable } from '@nestjs/common';
import { LineAccountStore } from '#modules/line/port/line-account-store.port.js';

/**
 * Exported for the schedule module: which account a round of the team sends from. A chosen account must be the
 * team's (null otherwise); no choice means the team's first account (null when it has none).
 */
@Injectable()
export class ResolveSenderService {
  constructor(private readonly accounts: LineAccountStore) {}
  async execute(workspaceId: number, chosen: number | null): Promise<number | null> {
    if (chosen !== null) return (await this.accounts.get(workspaceId, chosen))?.id ?? null;
    return (await this.accounts.list(workspaceId))[0]?.id ?? null;
  }
}
