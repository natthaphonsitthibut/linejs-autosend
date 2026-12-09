import { z } from 'zod';
import { InvalidLineAccount } from '#modules/line/model/line.errors.js';
import { accountNameMax } from '#modules/line/model/line-account.js';
import { ZodValidationPipe } from '#shared/http/zod-validation.pipe.js';
import { displayName } from '#shared/text/display-name.js';

const nameReason = `กรุณาระบุชื่อบัญชี ความยาวไม่เกิน ${accountNameMax} ตัวอักษร`;
const name = displayName(accountNameMax, nameReason);
const invalid = (message: string) => new InvalidLineAccount(message);

/** A new account: the name is optional ("บัญชี LINE <n>" when left out). */
export const newLineAccount = z.strictObject({ name: name.optional() }, { error: 'ข้อมูลไม่ถูกต้อง' });
export type NewLineAccount = z.output<typeof newLineAccount>;
export const newLineAccountPipe = new ZodValidationPipe(newLineAccount, invalid);

export const lineAccountName = z.strictObject({ name }, { error: 'ข้อมูลไม่ถูกต้อง' });
export type LineAccountName = z.output<typeof lineAccountName>;
export const lineAccountNamePipe = new ZodValidationPipe(lineAccountName, invalid);
