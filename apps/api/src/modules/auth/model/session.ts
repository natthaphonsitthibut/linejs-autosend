import { createHash, randomBytes } from 'node:crypto';

/** Someone who can log in. Only the e-mail is known about them. */
export interface User {
  id: number;
  email: string;
}

/** A session lasts 30 days from logging in. */
export const sessionLifetimeMs = 30 * 24 * 60 * 60 * 1000;
export const passwordMin = 8;
export const passwordMax = 128;

/** A new session token for the cookie (32 random bytes, base64url); only its hash is stored. */
export const newSessionToken = () => randomBytes(32).toString('base64url');
/** What the database keeps of a token: its SHA-256, hex. A leaked table cannot be replayed as cookies. */
export const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');
/** E-mails are kept trimmed and lower-case, so one address is one account whatever its case. */
export const normalEmail = (email: string) => email.trim().toLowerCase();
