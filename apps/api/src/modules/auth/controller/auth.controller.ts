import { Body, Controller, Get, Headers, HttpCode, Post, Req, Res } from '@nestjs/common';
import { type Credentials, credentialsPipe } from '#modules/auth/dto/auth.request.js';
import type { MeResponse } from '#modules/auth/dto/auth.response.js';
import { LogInService } from '#modules/auth/service/log-in.service.js';
import { LogOutService } from '#modules/auth/service/log-out.service.js';
import { SignUpService } from '#modules/auth/service/sign-up.service.js';
import { AppConfig } from '#shared/config/app-config.js';
import {
  clearedSessionCookie,
  PublicRoute,
  sessionCookie,
  sessionToken,
} from '#shared/http/session-cookie.js';
import type { SignedInRequest } from './session.guard.js';

/** The part of Express's response used here. */
interface Reply {
  setHeader(name: string, value: string): void;
}

@Controller('api/auth')
export class AuthController {
  constructor(
    private readonly signUp: SignUpService,
    private readonly logIn: LogInService,
    private readonly logOut: LogOutService,
    private readonly config: AppConfig,
  ) {}

  @PublicRoute() @Post('signup') async signup(
    @Body(credentialsPipe) body: Credentials,
    @Res({ passthrough: true }) res: Reply,
  ): Promise<MeResponse> {
    const { user, token } = await this.signUp.execute(body);
    res.setHeader('set-cookie', sessionCookie(token, this.config.cookieSecure));
    return user;
  }

  @PublicRoute() @HttpCode(200) @Post('login') async login(
    @Body(credentialsPipe) body: Credentials,
    @Res({ passthrough: true }) res: Reply,
  ): Promise<MeResponse> {
    const { user, token } = await this.logIn.execute(body);
    res.setHeader('set-cookie', sessionCookie(token, this.config.cookieSecure));
    return user;
  }

  @HttpCode(204) @Post('logout') async logout(
    @Headers('cookie') cookie: string | undefined,
    @Res({ passthrough: true }) res: Reply,
  ) {
    await this.logOut.execute(sessionToken(cookie));
    res.setHeader('set-cookie', clearedSessionCookie(this.config.cookieSecure));
  }

  @Get('me') me(@Req() req: SignedInRequest): MeResponse {
    return { email: req.user?.email ?? '' };
  }
}
