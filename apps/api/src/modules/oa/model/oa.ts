import { createHmac, timingSafeEqual } from 'node:crypto';

/** One person acknowledging one case in one group. Only the name LINE shows is kept about them. */
export interface Acknowledgement {
  id: number;
  ticket: string;
  groupId: string;
  lineUserId: string;
  displayName: string;
  at: string;
}
/** Recorded in the team whose OA received the press. */
export type NewAcknowledgement = Omit<Acknowledgement, 'id'> & { workspaceId: number };

/** A team's LINE OA: the secret LINE signs its webhooks with, and the token its replies use (optional). */
export interface OaChannel {
  id: number;
  workspaceId: number;
  name: string;
  channelSecret: string;
  accessToken: string | null;
}
/** What the console sees of it: never the secret or the token. */
export interface OaChannelView {
  id: number;
  name: string;
  hasAccessToken: boolean;
  webhookPath: string;
}
export const oaNameMax = 50;
export const webhookPath = (channelId: number) => `/api/oa/${channelId}/webhook`;
export const toChannelView = (c: OaChannel): OaChannelView => ({
  id: c.id,
  name: c.name,
  hasAccessToken: c.accessToken !== null,
  webhookPath: webhookPath(c.id),
});

/** A Messaging API message this module replies with. */
export type OaMessage = { type: 'text'; text: string } | { type: 'flex'; altText: string; contents: object };

export const ticketMax = 40;
export const displayNameMax = 100;
export const unknownName = 'ผู้ใช้ LINE';
const notice = /^แจ้งเคส\s+(\S{1,40})\s*$/;
const ackPrefix = 'ack:';

/** LINE signs the raw body: base64(HMAC-SHA256(channel secret, body)). Compared in constant time. */
export function signatureMatches(secret: string, body: Buffer, signature: string | undefined): boolean {
  if (!signature) return false;
  const expected = createHmac('sha256', secret).update(body).digest();
  const given = Buffer.from(signature, 'base64');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** The case number in "แจ้งเคส <number>", or null for any other text. */
export function caseNoticeTicket(text: string): string | null {
  return notice.exec(text.trim())?.[1] ?? null;
}
/** The case number an acknowledge button carries, or null. */
export function acknowledgedTicket(data: string): string | null {
  if (!data.startsWith(ackPrefix)) return null;
  const ticket = data.slice(ackPrefix.length);
  return ticket && ticket.length <= ticketMax && !/\s/.test(ticket) ? ticket : null;
}

/** The card shown under a case notice: the case number and one "รับทราบ" button. */
export function caseCard(ticket: string): OaMessage {
  return {
    type: 'flex',
    altText: `เคส ${ticket} — กดรับทราบ`,
    contents: {
      type: 'bubble',
      body: {
        type: 'box',
        layout: 'vertical',
        spacing: 'sm',
        contents: [
          { type: 'text', text: 'แจ้งเคส', size: 'sm', color: '#888888' },
          { type: 'text', text: ticket, size: 'xl', weight: 'bold', wrap: true },
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        contents: [
          {
            type: 'button',
            style: 'primary',
            action: { type: 'postback', label: 'รับทราบ', data: ackPrefix + ticket, displayText: 'รับทราบ' },
          },
        ],
      },
    },
  };
}

const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Bangkok',
  hour: '2-digit',
  minute: '2-digit',
});
/** "รับทราบเคส A1 โดย สมชาย เวลา 08:05 น." or, when it was already done, "สมชาย รับทราบเคส A1 ไปแล้วเมื่อ 08:05 น." */
export function acknowledgementReply(ack: Acknowledgement, created: boolean): OaMessage {
  const time = clock.format(new Date(ack.at));
  const text = created
    ? `รับทราบเคส ${ack.ticket} โดย ${ack.displayName} เวลา ${time} น.`
    : `${ack.displayName} รับทราบเคส ${ack.ticket} ไปแล้วเมื่อ ${time} น.`;
  return { type: 'text', text };
}

/** The name kept: trimmed, at most 100 characters, "ผู้ใช้ LINE" when LINE gave none. */
export function keptName(name: string | null): string {
  const kept = name?.trim().slice(0, displayNameMax);
  if (!kept) return unknownName;
  return kept;
}
