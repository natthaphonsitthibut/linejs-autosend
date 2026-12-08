import type { DataSourceOptions } from 'typeorm';
import { DeliveryEntity } from '#modules/schedule/model/delivery.entity.js';
import { ScheduleEntity, ScheduleTargetEntity } from '#modules/schedule/model/schedule.entity.js';
import { CreateSchedules1796900000000 } from './migrations/1796900000000-create-schedules.js';

export const entities = [ScheduleEntity, ScheduleTargetEntity, DeliveryEntity];
export const migrations = [CreateSchedules1796900000000];

/** Migrations run on start so the owner never has to type a command; synchronize stays off. */
export const databaseOptions = (url: string): DataSourceOptions => ({
  type: 'postgres',
  url,
  entities,
  migrations,
  migrationsRun: true,
  synchronize: false,
});
