import { createHash, randomBytes } from 'node:crypto';

/** The secret in an invitation link (32 random bytes, base64url); only its SHA-256 is stored. */
export const newInvitationToken = () => randomBytes(32).toString('base64url');
export const invitationTokenHash = (token: string) => createHash('sha256').update(token).digest('hex');
export const isInvitationToken = (value: string) => /^[\w-]{43}$/.test(value);
