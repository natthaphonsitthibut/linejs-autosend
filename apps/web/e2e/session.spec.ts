import { addRound, connect, dropSession, expect, header, restoreSession, test } from './support/app';
import type { Page } from '@playwright/test';

// Exact names: while the label swaps, the old one is still read for a moment (both texts at once).
const state = (page: Page, label: string) => header(page).getByRole('button', { name: label, exact: true });
const check = (page: Page, label: string) => state(page, label).click();
const sessions = (page: Page) => page.getByRole('table', { name: 'ประวัติการเชื่อมต่อบัญชี LINE' });
const rows = (page: Page) =>
  sessions(page)
    .getByRole('row')
    .filter({ has: page.getByRole('cell') });
const openHistory = (page: Page) =>
  page
    .getByRole('navigation', { name: 'เมนูหลัก' })
    .getByRole('link', { name: /^ประวัติการส่ง/ })
    .click();

test('a dropped session shows when and why; reconnecting clears it; the history keeps both', async ({
  page,
}) => {
  await page.goto('/');
  await connect(page);
  await openHistory(page);
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText('เชื่อมต่อสำเร็จ');

  dropSession('logged-out');
  await check(page, 'การเชื่อมต่อปกติ');
  const alert = page.getByRole('alert').filter({ hasText: 'หลุดเมื่อ' });
  await expect(alert).toContainText(/หลุดเมื่อ \d\d:\d\d น\. · สาเหตุ: ถูกออกจากระบบจากแอป LINE/);
  await expect(state(page, 'การเชื่อมต่อหลุด')).toBeVisible();
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).first()).toContainText('การเชื่อมต่อหลุด');
  await expect(rows(page).first()).toContainText('ถูกออกจากระบบจากแอป LINE');
  await expect(rows(page).first()).toContainText('น้อยกว่า 1 นาที');

  restoreSession();
  await alert.getByRole('button', { name: 'เชื่อมต่อใหม่' }).click();
  await expect(state(page, 'การเชื่อมต่อปกติ')).toBeVisible({ timeout: 15_000 });
  await expect(alert).toBeHidden();
  await expect(rows(page)).toHaveCount(3);
  await expect(rows(page).first()).toContainText('เชื่อมต่อสำเร็จ');
});

test('a network blip while checking is not a drop', async ({ page }) => {
  await page.goto('/');
  await connect(page);
  dropSession('network');
  await check(page, 'การเชื่อมต่อปกติ');
  await expect(state(page, 'ตรวจสอบไม่ได้ชั่วคราว')).toBeVisible();
  await expect(page.getByRole('alert').filter({ hasText: 'หลุดเมื่อ' })).toBeHidden();
  await openHistory(page);
  await expect(rows(page)).toHaveCount(1);

  restoreSession();
  await check(page, 'ตรวจสอบไม่ได้ชั่วคราว');
  await expect(state(page, 'การเชื่อมต่อปกติ')).toBeVisible();
  await expect(rows(page)).toHaveCount(1);
});

test('disconnecting is recorded as the owner ending the connection, not as a drop', async ({ page }) => {
  await page.goto('/');
  await connect(page);
  await header(page).getByRole('button', { name: 'ยกเลิกการเชื่อมต่อ' }).click();
  await header(page)
    .getByRole('group', { name: 'ยืนยันการยกเลิกการเชื่อมต่อ' })
    .getByRole('button', { name: 'ยกเลิกการเชื่อมต่อ' })
    .click();
  await expect(header(page)).toContainText('ยังไม่ได้เชื่อมต่อ');
  await openHistory(page);
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).first()).toContainText('ยกเลิกการเชื่อมต่อ');
  await expect(rows(page).first()).toContainText('น้อยกว่า 1 นาที');
});

test('the history tab count says what it counts: deliveries that need checking, not all of them', async ({
  page,
}) => {
  await page.goto('/');
  await connect(page);
  await addRound(page, { name: 'รอบเช้า', time: '08:00', days: 'ทุกวัน', groups: [1, 2] });
  dropSession('network');
  const row = page.getByRole('row', { name: /รอบเช้า/ });
  await row.getByRole('button', { name: 'ส่งทันที' }).click();
  await row.getByRole('group', { name: 'ยืนยันการส่ง' }).getByRole('button', { name: 'ยืนยันการส่ง' }).click();
  const count = page
    .getByRole('navigation', { name: 'เมนูหลัก' })
    .getByRole('link', { name: /^ประวัติการส่ง/ })
    .locator('[data-slot="badge"]');
  await expect(page.getByRole('link', { name: 'ประวัติการส่ง 2 รายการต้องตรวจสอบ' })).toBeVisible();
  await count.hover();
  await expect(page.getByRole('tooltip')).toHaveText('2 รายการต้องตรวจสอบ');
});
