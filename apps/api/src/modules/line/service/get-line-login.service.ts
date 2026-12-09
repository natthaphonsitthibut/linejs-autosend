import { Injectable } from '@nestjs/common';
import { AccountRegistry } from './account-registry.service.js';

/** Polled while connecting; once done, records who connected it and re-checks the session so the console turns green straight away. */
@Injectable()
export class GetLineLoginService {
  constructor(private readonly registry: AccountRegistry) {}
  async execute(workspaceId: number, accountId: number) {
    const account = await this.registry.settle(await this.registry.of(workspaceId, accountId));
    const state = this.registry.line(account).loginState();
    if (state.step === 'done') void this.registry.monitor(account).check();
    return state;
  }
}
