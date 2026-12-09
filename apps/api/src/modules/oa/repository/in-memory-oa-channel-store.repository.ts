import type { OaChannel } from '#modules/oa/model/oa.js';
import { OaChannelStore } from '#modules/oa/port/oa-channel-store.port.js';

/** OAs in memory (secrets in the clear: nothing leaves the process; every team counts as live). */
export class InMemoryOaChannelStore extends OaChannelStore {
  private rows: OaChannel[] = [];
  private next = 1;
  save(workspaceId: number, s: { name: string; channelSecret: string | null; accessToken: string | null }) {
    const found = this.rows.find((r) => r.workspaceId === workspaceId);
    if (found) {
      found.name = s.name;
      found.channelSecret = s.channelSecret ?? found.channelSecret;
      found.accessToken = s.accessToken ?? found.accessToken;
      return Promise.resolve({ ...found });
    }
    if (s.channelSecret === null) return Promise.resolve(null);
    const row = {
      id: this.next++,
      workspaceId,
      name: s.name,
      channelSecret: s.channelSecret,
      accessToken: s.accessToken,
    };
    this.rows.push(row);
    return Promise.resolve({ ...row });
  }
  forTeam(workspaceId: number) {
    const row = this.rows.find((r) => r.workspaceId === workspaceId);
    return Promise.resolve(row ? { ...row } : null);
  }
  live(channelId: number) {
    const row = this.rows.find((r) => r.id === channelId);
    return Promise.resolve(row ? { ...row } : null);
  }
  remove(workspaceId: number) {
    const before = this.rows.length;
    this.rows = this.rows.filter((r) => r.workspaceId !== workspaceId);
    return Promise.resolve(this.rows.length < before);
  }
}
