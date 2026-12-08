import type { DataSourceOptions } from 'typeorm';
import { DeliveryEntity } from '../model/delivery.entity';
import { ScheduleEntity, ScheduleTargetEntity } from '../model/schedule.entity';
import { CreateSchedules1796900000000 } from './migrations/1796900000000-create-schedules';

export const entities = [ScheduleEntity, ScheduleTargetEntity, DeliveryEntity];
export const migrations = [CreateSchedules1796900000000];

export function databaseUrl() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is required (see .env.example)');
  return url;
}
/** Migrations run on start so the owner never has to type a command; synchronize stays off. */
export const databaseOptions = (url = databaseUrl()): DataSourceOptions => ({
  type: 'postgres',
  url,
  entities,
  migrations,
  migrationsRun: true,
  synchronize: false,
});
