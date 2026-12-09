import { addRound, connect, expect, restoreSession, test, unconfirmSends } from './support/app';
import type { Page } from '@playwright/test';

// A send LINE never confirmed: the owner looks in the group and settles it, so nothing stays "รอตรวจสอบ" forever.
const historyLink = (page: Page) =>
  page.getByRole('navigation', { name: 'เมนูหลัก' }).getByRole('link', { name: /^ประวัติการส่ง/ });
const rowOf = (page: Page, group: string) => page.getByRole('row').filter({ hasText: group }).first();

test('the owner settles unconfirmed deliveries: arrived, or not and then sends again', async ({ page }) => {
  await page.goto('/');
  await connect(page);
  await addRound(page, { name: 'รอบเช้า', time: '08:00', days: 'ทุกวัน', groups: [1, 2] });
  unconfirmSends();
  const round = page.getByRole('row', { name: /รอบเช้า/ });
  await round.getByRole('button', { name: 'ส่งทันที' }).click();
  await round.getByRole('group', { name: 'ยืนยันการส่ง' }).getByRole('button', { name: 'ยืนยันการส่ง' }).click();
  await historyLink(page).click();
  await expect(page.getByRole('row').filter({ hasText: 'รอตรวจสอบ' })).toHaveCount(2);
  await expect(page.getByRole('link', { name: 'ประวัติการส่ง 2 รายการต้องตรวจสอบ' })).toBeVisible();
  restoreSession();

  const first = rowOf(page, 'เขต 01');
  await expect(first.getByRole('button', { name: 'ส่งอีกครั้ง' })).toHaveCount(0);
  await first.getByRole('button', { name: 'ยืนยันผล' }).click();
  const ask = first.getByRole('group', { name: 'ข้อความถึงกลุ่มหรือไม่' });
  await ask.getByRole('button', { name: 'ถึงแล้ว' }).click();
  await expect(first).toContainText('ส่งสำเร็จ');
  await expect(first).toContainText('ตรวจสอบในกลุ่มแล้ว: ข้อความถึงกลุ่ม');
  await expect(page.getByRole('link', { name: 'ประวัติการส่ง 1 รายการต้องตรวจสอบ' })).toBeVisible();

  const second = rowOf(page, 'เขต 02');
  await second.getByRole('button', { name: 'ยืนยันผล' }).click();
  await second.getByRole('group', { name: 'ข้อความถึงกลุ่มหรือไม่' }).getByRole('button', { name: 'ไม่ถึง' }).click();
  await expect(second).toContainText('ส่งไม่สำเร็จ');
  await second.getByRole('button', { name: 'ส่งอีกครั้ง' }).click();
  await second
    .getByRole('group', { name: 'ยืนยันการส่งอีกครั้ง' })
    .getByRole('button', { name: 'ยืนยันการส่ง' })
    .click();
  await expect(
    page.getByRole('row').filter({ hasText: 'เขต 02' }).filter({ hasText: 'ส่งสำเร็จ' }),
  ).toHaveCount(1);
});

test('cancelling the check leaves the delivery as it was', async ({ page }) => {
  await page.goto('/');
  await connect(page);
  await addRound(page, { name: 'รอบเช้า', time: '08:00', days: 'ทุกวัน', groups: [1] });
  unconfirmSends();
  const round = page.getByRole('row', { name: /รอบเช้า/ });
  await round.getByRole('button', { name: 'ส่งทันที' }).click();
  await round.getByRole('group', { name: 'ยืนยันการส่ง' }).getByRole('button', { name: 'ยืนยันการส่ง' }).click();
  await historyLink(page).click();
  const row = rowOf(page, 'เขต 01');
  await expect(row).toContainText('รอตรวจสอบ');
  await row.getByRole('button', { name: 'ยืนยันผล' }).click();
  await row.getByRole('group', { name: 'ข้อความถึงกลุ่มหรือไม่' }).getByRole('button', { name: 'ยกเลิก' }).click();
  await expect(row).toContainText('รอตรวจสอบ');
  await expect(row.getByRole('button', { name: 'ยืนยันผล' })).toBeVisible();
});
