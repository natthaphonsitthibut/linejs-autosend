import { z } from 'zod';

/** Who is logged in: the e-mail only. */
export const meResponse = z.strictObject({ email: z.string() });
export type MeResponse = z.output<typeof meResponse>;

/** The logged-in user a request carries (set by the session guard). */
export interface SessionUser {
  id: number;
  email: string;
}
