import { Global, Module } from '@nestjs/common';
import { AppConfig } from './app-config.js';

/** Global on purpose (config is the one cross-cutting dependency every module may read). */
@Global()
@Module({
  providers: [{ provide: AppConfig, useFactory: () => AppConfig.fromEnv() }],
  exports: [AppConfig],
})
export class ConfigModule {}
