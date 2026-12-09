import type { Acknowledgement, NewAcknowledgement } from '#modules/oa/model/oa.js';
import { AcknowledgementLog } from '#modules/oa/port/acknowledgement-log.port.js';

/** Acknowledgements in memory, for tests and runs without a database. */
export class InMemoryAcknowledgementLog extends AcknowledgementLog {
  private rows: (Acknowledgement & { workspaceId: number })[] = [];
  /** The team the single OA feeds when none is named (the in-memory store knows no bin: team 1). */
  defaultTeam = 1;
  acknowledge({ workspaceId, ...ack }: NewAcknowledgement) {
    const team = workspaceId ?? this.defaultTeam;
    const existing = this.rows.find(
      (r) => r.workspaceId === team && r.ticket === ack.ticket && r.lineUserId === ack.lineUserId,
    );
    if (existing) return Promise.resolve({ ack: view(existing), created: false });
    const row = { id: this.rows.length + 1, workspaceId: team, ...ack };
    this.rows.push(row);
    return Promise.resolve({ ack: view(row), created: true });
  }
  recent(workspaceId: number, limit: number) {
    return Promise.resolve(
      [...this.rows]
        .reverse()
        .filter((r) => r.workspaceId === workspaceId)
        .slice(0, limit)
        .map(view),
    );
  }
}
const view = ({
  workspaceId: _team,
  ...row
}: Acknowledgement & { workspaceId: number }): Acknowledgement => ({
  ...row,
});
