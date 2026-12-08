import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { LineGateway } from '../port/line';

@Injectable()
export class AccountService {
  constructor(private readonly line: LineGateway) {}
  async status() { return { ...(await this.line.account()), login: this.line.loginState() }; }
  startLogin() { return this.line.startLogin(); }
  loginState() { return this.line.loginState(); }
  cancelLogin() { this.line.cancelLogin(); }
  logout() { return this.line.logout(); }
  async groups() {
    try { return await this.line.groups(); }
    catch { throw new ServiceUnavailableException('ไม่สามารถดึงรายชื่อกลุ่มได้ โปรดตรวจสอบการเชื่อมต่อบัญชี LINE'); }
  }
}
