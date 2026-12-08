import { z } from 'zod';
import { InvalidRequest } from '#shared/errors/domain-error.js';
import { ZodValidationPipe } from '#shared/http/zod-validation.pipe.js';

/** ?limit=1–500 rows of history, newest first (default 200). */
export const deliveriesQuery = z.object({ limit: z.coerce.number().int().min(1).max(500).default(200) });
export type DeliveriesQuery = z.output<typeof deliveriesQuery>;
export const deliveriesQueryPipe = new ZodValidationPipe(deliveriesQuery, () => new InvalidRequest());
