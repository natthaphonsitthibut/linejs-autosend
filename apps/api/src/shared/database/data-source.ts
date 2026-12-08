import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { AppConfig } from '#shared/config/app-config.js';
import { databaseOptions } from './options.js';

/** CLI data source for migrations (pnpm migration:*). */
export default new DataSource(databaseOptions(AppConfig.fromEnv().databaseUrl));
