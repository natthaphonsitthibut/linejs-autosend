import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppConfig } from '#shared/config/app-config.js';
import { webAppFallback } from '#shared/http/web-app.fallback.js';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(AppConfig);
  app.useStaticAssets(config.webDir, { index: 'index.html' });
  app.use(webAppFallback(config.webDir));
  app.enableShutdownHooks();
  // Loopback only: this server sends LINE messages from the owner's account.
  await app.listen(config.port, '127.0.0.1');
}
void bootstrap();
