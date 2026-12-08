import { PipeTransform } from '@nestjs/common';
import type { z } from 'zod';
import { DomainError } from '#shared/errors/domain-error.js';

/**
 * Validates a request part against a zod allow-list at the HTTP boundary. A rejection becomes the module's typed
 * error carrying the first issue's message (the schemas word every issue in Thai, in form order).
 */
export class ZodValidationPipe<S extends z.ZodType> implements PipeTransform<unknown, z.output<S>> {
  constructor(
    private readonly schema: S,
    private readonly reject: (message: string) => DomainError,
  ) {}
  transform(value: unknown): z.output<S> {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;
    throw this.reject(result.error.issues[0]?.message ?? '');
  }
}
