import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { databaseOptions } from './options';

/** CLI data source for migrations (pnpm migration:*). */
export default new DataSource(databaseOptions());
