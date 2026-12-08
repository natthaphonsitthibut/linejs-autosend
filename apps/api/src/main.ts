import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { resolve } from 'node:path';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.useStaticAssets(resolve(process.env.WEB_DIR ?? resolve(__dirname, '../../web/dist/browser')), {
    index: 'index.html',
  });
  app.enableShutdownHooks();
  // Loopback only: this server sends LINE messages from the owner's account.
  await app.listen(Number(process.env.PORT ?? 4314), '127.0.0.1');
}
void bootstrap();
