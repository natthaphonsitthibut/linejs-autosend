import { z } from 'zod';
import { InvalidCredentials } from '#modules/auth/model/auth.errors.js';
import { normalEmail, passwordMax, passwordMin } from '#modules/auth/model/session.js';
import { ZodValidationPipe } from '#shared/http/zod-validation.pipe.js';

const emailReason = 'กรุณากรอกอีเมลให้ถูกต้อง';
const passwordReason = `รหัสผ่านต้องยาว ${passwordMin}–${passwordMax} ตัวอักษร`;

/** E-mail and password, for signing up and logging in. The e-mail comes out trimmed and lower-case. */
export const credentials = z.strictObject(
  {
    email: z
      .string({ error: emailReason })
      .transform(normalEmail)
      .pipe(z.email({ error: emailReason }).max(254, emailReason)),
    password: z
      .string({ error: passwordReason })
      .min(passwordMin, passwordReason)
      .max(passwordMax, passwordReason),
  },
  { error: 'ข้อมูลไม่ถูกต้อง' },
);
export type Credentials = z.output<typeof credentials>;
export const credentialsPipe = new ZodValidationPipe(credentials, (m) => new InvalidCredentials(m));
