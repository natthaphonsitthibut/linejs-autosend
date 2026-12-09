import { expect, type Locator, type Page, test as base } from '@playwright/test';
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from 'pg';

const databaseUrl =
  process.env['E2E_DATABASE_URL'] ?? 'postgres://postgres:postgres@127.0.0.1:5433/linejs_autosend_e2e';

export const owner = { email: 'owner@example.com', password: 'owner-password' };
/** The owner's team every journey starts in (id 1). */
export const team = 'ทีมทดสอบ';

/**
 * Every journey starts from an empty database and a disconnected (fake) LINE account, logged in as the owner of one
 * team (the browser and `request` share the session cookie).
 */
export const test = base.extend<{ fresh: undefined }>({
  fresh: [
    async ({ page }, use) => {
      restoreSession();
      const db = new Client({ connectionString: databaseUrl });
      await db.connect();
      await db.query(
        'TRUNCATE login_attempts, deliveries, schedule_targets, schedules, session_events, case_acknowledgements, line_oa_channels, line_accounts, workspace_invitations, workspace_members, workspaces, user_sessions, users RESTART IDENTITY',
      );
      expect((await page.request.post('/api/auth/signup', { data: owner })).status()).toBe(201);
      expect((await page.request.post('/api/workspaces', { data: { name: team } })).status()).toBe(201);
      // The server keeps one fake LINE account per account id across journeys: make ids 1–3 and remove them, which
      // logs those fakes out and forgets them, so the team starts without LINE accounts and nothing connected.
      for (let i = 0; i < 3; i++) await page.request.post('/api/w/1/line/accounts', { data: {} });
      for (const id of [1, 2, 3]) await page.request.delete(`/api/w/1/line/accounts/${id}`);
      await db.query('TRUNCATE session_events, line_accounts RESTART IDENTITY CASCADE');
      await db.end();
      await use(undefined);
    },
    { auto: true },
  ],
});
export { expect };

/** The fake LINE account's control file (read on every session check; LINE_FAKE=1 only). */
const control = () => join(process.env['E2E_DATA_DIR'] ?? '', 'fake-line.json');
/** From now on the fake's session checks fail the way LINE would: logged out on the phone, or no network. */
export function dropSession(kind: 'logged-out' | 'revoked' | 'network') {
  writeFileSync(control(), JSON.stringify({ verify: kind }));
}
/** From now on the fake's sends go out but LINE never confirms them: they end as "รอตรวจสอบ". */
export function unconfirmSends() {
  writeFileSync(control(), JSON.stringify({ send: 'unconfirmed' }));
}
/** The fake's session checks and sends work again. */
export function restoreSession() {
  rmSync(control(), { force: true });
}

export const header = (page: Page) => page.getByRole('banner');

/** Connects the fake LINE account through the real QR → PIN flow. */
export async function connect(page: Page) {
  await header(page).getByRole('button', { name: 'เชื่อมต่อบัญชี LINE' }).click();
  // The fake walks QR → PIN → done like the real flow: about five steps of LINE_FAKE_STEP_MS.
  await expect(header(page)).toContainText('บัญชีทดสอบ', { timeout: 15_000 });
}

export async function box(locator: Locator) {
  const b = await locator.boundingBox();
  if (!b) throw new Error(`${locator.toString()} is not rendered`);
  return b;
}

/** Sets the round time through the time picker: hour column, minute column, then OK. */
export async function setTime(page: Page, hhmm: string) {
  const [h = '', m = ''] = hhmm.split(':');
  await page.getByRole('button', { name: /^เวลาส่ง / }).click();
  const picker = page.getByRole('dialog', { name: 'เลือกเวลาส่ง' });
  await picker.getByRole('listbox', { name: 'ชั่วโมง' }).getByRole('option', { name: h, exact: true }).click();
  await picker.getByRole('listbox', { name: 'นาที' }).getByRole('option', { name: m, exact: true }).click();
  await picker.getByRole('button', { name: 'ตกลง' }).click();
  await expect(page.getByRole('button', { name: `เวลาส่ง ${hhmm} น.` })).toBeVisible();
}

/** Picks groups in the editor's combobox by searching their district number. */
export async function pickGroups(page: Page, numbers: number[]) {
  const box = page.getByRole('combobox', { name: 'ค้นหาและเลือกกลุ่มปลายทาง' });
  for (const n of numbers) {
    const name = `กลุ่มทดสอบ เขต ${String(n).padStart(2, '0')}`;
    await box.fill(name);
    await page.getByRole('option', { name }).click();
  }
  await box.fill('');
  await box.press('Escape');
}

/** Creates a round through the editor. */
export async function addRound(
  page: Page,
  opts: { name: string; time: string; days?: 'วันทำการ' | 'ทุกวัน'; groups: number[] },
) {
  await page.getByRole('button', { name: 'เพิ่มรอบการส่ง' }).first().click();
  await page.getByLabel('ชื่อรอบการส่ง').fill(opts.name);
  await setTime(page, opts.time);
  if (opts.days) await page.getByRole('button', { name: opts.days, exact: true }).click();
  await pickGroups(page, opts.groups);
  await page.getByRole('button', { name: 'บันทึก', exact: true }).click();
  await expect(page.getByRole('row', { name: new RegExp(opts.name) })).toBeVisible();
}
