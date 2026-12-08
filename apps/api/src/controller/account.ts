import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import { AccountService } from '../service/account';

@Controller('api/line')
export class AccountController {
  constructor(private readonly service: AccountService) {}
  @Get('status') status() {
    return this.service.status();
  }
  @HttpCode(200) @Post('login') login() {
    return this.service.startLogin();
  }
  @Get('login') loginState() {
    return this.service.loginState();
  }
  @HttpCode(204) @Post('login/cancel') cancel() {
    this.service.cancelLogin();
  }
  @HttpCode(204) @Post('logout') async logout() {
    await this.service.logout();
  }
  @Get('groups') groups() {
    return this.service.groups();
  }
  @HttpCode(200) @Post('check') check() {
    return this.service.checkSession();
  }
}
