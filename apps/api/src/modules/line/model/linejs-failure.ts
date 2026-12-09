import { safeDetail, type SessionErrorKind } from './session.js';

/**
 * Why a session check failed, from what LINEJS said (`CODE: message`, the same through the CLI and the SDK).
 * Device logouts first: LINE reports them inside AUTH_FAILED too. A call that ran out of time is the network.
 */
export function sessionKindOf(said: string, timedOut: boolean): SessionErrorKind {
  if (said.includes('NOT_AUTHORIZED_DEVICE')) return 'logged-out';
  if (/status=40[13]\b|AUTH_FAILED|AUTHENTICATION_FAILED|MUST_REFRESH|INVALID_TOKEN/.test(said))
    return 'revoked';
  if (
    timedOut ||
    /ETIMEDOUT|ENOTFOUND|ECONNRESET|ECONNREFUSED|EAI_AGAIN|fetch failed|timed out|TimeoutError|AbortError/i.test(
      said,
    )
  )
    return 'network';
  return 'unknown';
}

/** The login failure the owner sees: LINE's code and message, with URLs and anything token-like removed. */
export function loginFailureReason(code: string | null, message: string | null): string {
  if (!code) return 'เชื่อมต่อบัญชี LINE ไม่สำเร็จ โปรดลองอีกครั้ง';
  const said = safeDetail(message);
  return 'เชื่อมต่อบัญชี LINE ไม่สำเร็จ (' + code + (said ? ': ' + said : '') + ')';
}

const fields = (v: unknown) =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

/**
 * The message ID LINE gave a send to this group, or what is wrong with the reply (field names and types only,
 * never values). `to` is optional: LINE's reply to an E2EE group message leaves it out (real account, 9 Dec 2026).
 */
export function readSentMessage(message: unknown, groupId: string): { id: string } | { problems: string[] } {
  const m = fields(message);
  if (!m) return { problems: ['message: missing'] };
  const problems: string[] = [];
  const id = m['id'];
  if (typeof id !== 'string' || !id.trim())
    problems.push('id: ' + (id === undefined ? 'missing' : typeof id));
  const to = m['to'];
  if (to !== undefined && to !== groupId) problems.push('to: another chat');
  return problems.length || typeof id !== 'string' ? { problems } : { id };
}
