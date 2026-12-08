import { Account, BeforeSendError, Group, LineGateway, LoginState } from '../port/line';

/** Stand-in for LINE (LINE_FAKE=1): same contract, no network. For UI checks and demos only. */
export class FakeLineGateway extends LineGateway {
  private state: LoginState = { step: 'idle' };
  private name: string | null = null;
  private timers: NodeJS.Timeout[] = [];
  private count = 0;
  readonly sent: { groupId: string; text: string }[] = [];
  constructor(private readonly stepMs = Number(process.env.LINE_FAKE_STEP_MS) || 1500) {
    super();
  }

  async account(): Promise<Account> {
    return { loggedIn: this.name !== null, displayName: this.name, pictureUrl: null };
  }
  loginState() {
    return this.state;
  }
  startLogin(): LoginState {
    if (['starting', 'scan', 'pin'].includes(this.state.step)) return this.state;
    this.state = { step: 'starting' };
    const expiresAt = new Date(Date.now() + 180_000).toISOString();
    const grid = Array.from({ length: 25 }, (_, y) =>
      Array.from(
        { length: 25 },
        (_, x) => (x * 7 + y * 13) % 5 === 0 || ((x < 7 || x > 17) && (y < 7 || y > 17)),
      ),
    );
    this.later(1, () => {
      this.state = { step: 'scan', qr: grid, url: 'https://line.me/R/au/lgn/sq/fake', expiresAt };
    });
    this.later(3, () => {
      this.state = { step: 'pin', pin: '123456', expiresAt };
    });
    this.later(5, () => {
      this.name = 'บัญชีทดสอบ';
      this.state = { step: 'done', displayName: this.name };
    });
    return this.state;
  }
  cancelLogin() {
    this.timers.forEach(clearTimeout);
    this.state = ['starting', 'scan', 'pin'].includes(this.state.step)
      ? { step: 'failed', reason: 'ยกเลิกการเชื่อมต่อแล้ว' }
      : { step: 'idle' };
  }
  async logout() {
    this.name = null;
    this.state = { step: 'idle' };
  }
  async groups(): Promise<Group[]> {
    if (!this.name) throw new Error('not logged in');
    return Array.from({ length: 14 }, (_, i) => ({
      id: 'c' + String(i + 1).padStart(32, 'f'),
      name: `กลุ่มทดสอบ เขต ${String(i + 1).padStart(2, '0')}`,
    }));
  }
  async verify() {
    if (!this.name) throw new BeforeSendError('session');
  }
  async send(groupId: string, text: string) {
    await new Promise((r) => setTimeout(r, 200));
    this.sent.push({ groupId, text });
    return `fake-${++this.count}`;
  }
  private later(step: number, work: () => void) {
    this.timers.push(setTimeout(work, step * this.stepMs));
  }
}
