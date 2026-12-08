const { BeforeSendError } = require('../dist/port/line.js');
const { InMemoryDeliveries, InMemorySchedules } = require('../dist/repository/in-memory-store.js');
const { DispatchService } = require('../dist/service/dispatch.js');

const group = (n) => 'c' + String(n).padStart(32, '0');
// Fake LINE: records sends; `verifyError` / `sendError(groupId)` decide failures.
class FakeLine {
  constructor() {
    this.sent = [];
    this.verifyError = null;
    this.sendError = () => null;
  }
  async verify() {
    if (this.verifyError) throw this.verifyError;
  }
  async send(groupId, text) {
    this.sent.push({ groupId, text });
    const error = this.sendError(groupId);
    if (error) throw error;
    return 'msg-' + this.sent.length;
  }
}
function setup({ schedules = new InMemorySchedules(), journal = new InMemoryDeliveries() } = {}) {
  const line = new FakeLine();
  const dispatch = new DispatchService(line, journal);
  dispatch.pauseMs = 0;
  return { line, schedules, journal, dispatch };
}
const input = (over = {}) => ({
  name: 'รอบเช้า',
  time: '08:00',
  days: [1, 2, 3, 4, 5],
  enabled: true,
  targets: [1, 2, 3].map((n) => ({
    groupId: group(n),
    groupName: 'เขต ' + n,
    message: 'เคส {เลขที่} ถึง {กลุ่ม} รอบ {รอบ} {เวลา}',
  })),
  ...over,
});
const run = async (dispatch, claims) => {
  const r = await dispatch.deliver(claims);
  await r.done;
  return r;
};
module.exports = { BeforeSendError, FakeLine, group, setup, input, run };
