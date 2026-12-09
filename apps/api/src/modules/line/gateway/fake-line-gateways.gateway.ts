import { LineGateways } from '#modules/line/port/line-gateways.port.js';
import { FakeLineGateway, type FakeLineOptions } from './fake-line.gateway.js';

/** A fake LINE account per account id (LINE_FAKE=1 and tests), all steered by the same options and control file. */
export class FakeLineGateways extends LineGateways {
  private readonly made = new Map<number, FakeLineGateway>();
  /** Ids whose session was forgotten (tests check it). */
  readonly forgotten: number[] = [];
  constructor(private readonly options: FakeLineOptions = {}) {
    super();
  }
  for(accountId: number): FakeLineGateway {
    let line = this.made.get(accountId);
    if (!line) {
      line = new FakeLineGateway(this.options);
      this.made.set(accountId, line);
    }
    return line;
  }
  async forget(accountId: number) {
    await this.made.get(accountId)?.logout();
    this.made.delete(accountId);
    this.forgotten.push(accountId);
  }
  adoptLegacy() {
    return Promise.resolve(false);
  }
}
