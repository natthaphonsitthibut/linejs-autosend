import { SetMetadata } from '@nestjs/common';

const name = 'sid';
const maxAge = 30 * 24 * 60 * 60;

/** The session token from a Cookie header, or null. */
export function sessionToken(cookieHeader: string | undefined): string | null {
  for (const part of (cookieHeader ?? '').split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) {
      const value = rest.join('=');
      return /^[\w-]{20,200}$/.test(value) ? value : null;
    }
  }
  return null;
}
/** HttpOnly (no script reads it), SameSite=Lax (no cross-site form posts), 30 days; Secure behind HTTPS. */
export const sessionCookie = (token: string, secure: boolean) =>
  `${name}=${token}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
export const clearedSessionCookie = (secure: boolean) =>
  `${name}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;

const open = 'public-route';
/** A route anyone may call without a session (signing up, logging in). */
export const PublicRoute = () => SetMetadata(open, true);
export const publicRouteKey = open;
