import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { Clock, SystemClock } from '#shared/clock/clock.js';
import { AuthController } from './controller/auth.controller.js';
import { SessionGuard } from './controller/session.guard.js';
import { LoginAttempts } from './port/login-attempts.port.js';
import { SessionStore } from './port/session-store.port.js';
import { UserStore } from './port/user-store.port.js';
import { TypeOrmLoginAttempts } from './repository/typeorm-login-attempts.repository.js';
import { TypeOrmSessionStore } from './repository/typeorm-session-store.repository.js';
import { TypeOrmUserStore } from './repository/typeorm-user-store.repository.js';
import { AuthenticateSessionService } from './service/authenticate-session.service.js';
import { LogInService } from './service/log-in.service.js';
import { LogOutService } from './service/log-out.service.js';
import { OpenSessionService } from './service/open-session.service.js';
import { SignUpService } from './service/sign-up.service.js';

/** E-mail + password accounts and their sessions; the guard that keeps every other route behind a session. */
@Module({
  controllers: [AuthController],
  providers: [
    { provide: UserStore, useFactory: (db: DataSource) => new TypeOrmUserStore(db), inject: [DataSource] },
    {
      provide: SessionStore,
      useFactory: (db: DataSource) => new TypeOrmSessionStore(db),
      inject: [DataSource],
    },
    {
      provide: LoginAttempts,
      useFactory: (db: DataSource) => new TypeOrmLoginAttempts(db),
      inject: [DataSource],
    },
    { provide: Clock, useClass: SystemClock },
    { provide: APP_GUARD, useClass: SessionGuard },
    AuthenticateSessionService,
    OpenSessionService,
    SignUpService,
    LogInService,
    LogOutService,
  ],
  exports: [AuthenticateSessionService],
})
export class AuthModule {}
