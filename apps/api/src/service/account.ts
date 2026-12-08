import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { LineGateway } from '../port/line';
import { Events } from './events';
import { SessionMonitor } from './session';

@Injectable()
export class AccountService {
  constructor(
    private readonly line: LineGateway,
    private readonly session: SessionMonitor,
    private readonly events: Events,
  ) {}
  async status() {
    return { ...(await this.line.account()), login: this.line.loginState(), session: this.session.state() };
  }
  startLogin() {
    return this.line.startLogin();
  }
  /** Polled while connecting; once done, re-checks the session so the console turns green straight away. */
  loginState() {
    const state = this.line.loginState();
    if (state.step === 'done') void this.session.check();
    return state;
  }
  cancelLogin() {
    this.line.cancelLogin();
    this.events.emit('account');
  }
  async logout() {
    await this.line.logout();
    await this.session.check();
  }
  checkSession() {
    return this.session.check();
  }
  async groups() {
    try {
      return await this.line.groups();
    } catch {
      throw new ServiceUnavailableException('ไม่สามารถดึงรายชื่อกลุ่มได้ โปรดตรวจสอบการเชื่อมต่อบัญชี LINE');
    }
  }
}
