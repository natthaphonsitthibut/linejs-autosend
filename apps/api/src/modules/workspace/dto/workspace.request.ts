import { z } from 'zod';
import { normalEmail } from '#modules/auth/model/session.js';
import { InvalidWorkspaceRequest } from '#modules/workspace/model/workspace.errors.js';
import { nameMax } from '#modules/workspace/model/workspace.js';
import { ZodValidationPipe } from '#shared/http/zod-validation.pipe.js';
import { displayName } from '#shared/text/display-name.js';

const nameReason = `กรุณาระบุชื่อทีม ความยาวไม่เกิน ${nameMax} ตัวอักษร`;
const emailReason = 'กรุณากรอกอีเมลให้ถูกต้อง';
const roleReason = 'บทบาทต้องเป็นผู้แก้ไข (editor) หรือผู้ดู (viewer)';
const invalid = (message: string) => new InvalidWorkspaceRequest(message);
const invitedRole = z.enum(['editor', 'viewer'], { error: roleReason });

export const workspaceName = z.strictObject(
  { name: displayName(nameMax, nameReason) },
  { error: 'ข้อมูลไม่ถูกต้อง' },
);
export type WorkspaceName = z.output<typeof workspaceName>;
export const workspaceNamePipe = new ZodValidationPipe(workspaceName, invalid);

export const invitationRequest = z.strictObject(
  {
    email: z
      .string({ error: emailReason })
      .transform(normalEmail)
      .pipe(z.email({ error: emailReason }).max(254, emailReason)),
    role: invitedRole,
  },
  { error: 'ข้อมูลไม่ถูกต้อง' },
);
export type InvitationRequest = z.output<typeof invitationRequest>;
export const invitationRequestPipe = new ZodValidationPipe(invitationRequest, invalid);

export const memberRoleRequest = z.strictObject({ role: invitedRole }, { error: 'ข้อมูลไม่ถูกต้อง' });
export type MemberRoleRequest = z.output<typeof memberRoleRequest>;
export const memberRoleRequestPipe = new ZodValidationPipe(memberRoleRequest, invalid);

export const transferRequest = z.strictObject(
  { userId: z.int({ error: 'กรุณาเลือกสมาชิกที่จะรับโอน' }).positive('กรุณาเลือกสมาชิกที่จะรับโอน') },
  { error: 'ข้อมูลไม่ถูกต้อง' },
);
export type TransferRequest = z.output<typeof transferRequest>;
export const transferRequestPipe = new ZodValidationPipe(transferRequest, invalid);
