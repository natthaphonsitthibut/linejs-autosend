import { connect, expect, header, test } from './support/app';

test('connecting LINE in a new team creates its first account; a second account is added, shown and connected', async ({
  page,
}) => {
  await page.goto('/rounds');
  await connect(page);
  await page.getByRole('link', { name: 'ทีม', exact: true }).click();
  const accounts = page.getByRole('list', { name: 'บัญชี LINE ของทีม' });
  await expect(accounts).toContainText('บัญชี LINE 1');
  await expect(accounts).toContainText('เชื่อมต่อแล้ว: บัญชีทดสอบ');

  await page.getByLabel('ชื่อบัญชีใหม่ (ไม่ระบุก็ได้)').fill('บอทเย็น');
  await page.getByRole('button', { name: 'เพิ่มบัญชี LINE' }).click();
  await expect(accounts).toContainText('บอทเย็น');
  await expect(accounts).toContainText('ยังไม่ได้เชื่อมต่อ');

  const shown = header(page).getByRole('group', { name: 'บัญชี LINE ที่แสดง' });
  await shown.getByRole('button', { name: 'บอทเย็น' }).click();
  await expect(header(page)).toContainText('ยังไม่ได้เชื่อมต่อ');
  await connect(page);
  await expect(accounts).not.toContainText('ยังไม่ได้เชื่อมต่อ');

  await page.goto('/rounds/new');
  const sender = page.getByRole('group', { name: 'ส่งด้วยบัญชี LINE' });
  await expect(sender.getByRole('button', { name: 'บัญชี LINE 1' })).toHaveAttribute('aria-pressed', 'true');
  await sender.getByRole('button', { name: 'บอทเย็น' }).click();
  await expect(sender.getByRole('button', { name: 'บอทเย็น' })).toHaveAttribute('aria-pressed', 'true');
});
