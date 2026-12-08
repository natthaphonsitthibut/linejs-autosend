import { expect, type Locator, type Page, test as base } from '@playwright/test';
import { Client } from 'pg';

const databaseUrl =
  process.env['E2E_DATABASE_URL'] ?? 'postgres://postgres:postgres@127.0.0.1:5433/linejs_autosend_e2e';

/** Every journey starts from an empty database and a disconnected (fake) LINE account. */
export const test = base.extend<{ fresh: undefined }>({
  fresh: [
    async ({ request }, use) => {
      const db = new Client({ connectionString: databaseUrl });
      await db.connect();
      await db.query('TRUNCATE deliveries, schedule_targets, schedules RESTART IDENTITY');
      await db.end();
      await request.post('/api/line/logout');
      await use(undefined);
    },
    { auto: true },
  ],
});
export { expect };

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
