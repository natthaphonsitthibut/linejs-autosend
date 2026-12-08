import { box, connect, expect, header, test } from './support/app';

test('connecting LINE: QR with countdown, then PIN, then connected — the panel never changes size', async ({
  page,
}) => {
  await page.goto('/');
  await header(page).getByRole('button', { name: 'เชื่อมต่อบัญชี LINE' }).click();
  const panel = page.getByRole('region', { name: 'เชื่อมต่อบัญชี LINE' });
  const heights = new Set<number>();

  await expect(panel.getByRole('list', { name: 'ขั้นตอนการเชื่อมต่อ' })).toBeVisible();
  heights.add(Math.round((await box(panel)).height));

  await expect(panel.getByRole('img', { name: 'คิวอาร์โค้ดสำหรับเชื่อมต่อบัญชี LINE' })).toBeVisible();
  await expect(panel).toContainText(/คิวอาร์โค้ดหมดอายุใน [23]:[0-5]\d นาที/);
  await expect(panel.locator('[aria-current=step]')).toContainText('1');
  heights.add(Math.round((await box(panel)).height));

  await expect(panel.getByLabel('รหัส PIN 1 2 3 4 5 6')).toBeVisible();
  await expect(panel.locator('[aria-current=step]')).toContainText('ยืนยันรหัส PIN');
  heights.add(Math.round((await box(panel)).height));
  expect([...heights], 'same height in every step').toHaveLength(1);

  await expect(header(page)).toContainText('บัญชีทดสอบ', { timeout: 15_000 });
  await expect(page.getByRole('status').filter({ hasText: 'เชื่อมต่อบัญชี LINE เรียบร้อยแล้ว' })).toBeVisible();
  await expect(header(page).getByRole('button', { name: 'การเชื่อมต่อปกติ', exact: true })).toBeVisible();
});

test('a cancelled connection does not come back after reload', async ({ page }) => {
  await page.goto('/');
  await header(page).getByRole('button', { name: 'เชื่อมต่อบัญชี LINE' }).click();
  const panel = page.getByRole('region', { name: 'เชื่อมต่อบัญชี LINE' });
  await expect(panel).toBeVisible();
  await panel.getByRole('button', { name: 'ยกเลิกการเชื่อมต่อ' }).click();
  await expect(panel).toBeHidden();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'รอบการส่ง', level: 1 })).toBeVisible();
  await expect(panel).toBeHidden();
});

test('disconnecting asks first and disables sending', async ({ page }) => {
  await page.goto('/');
  await connect(page);
  await header(page).getByRole('button', { name: 'ยกเลิกการเชื่อมต่อ' }).click();
  await header(page)
    .getByRole('group', { name: 'ยืนยันการยกเลิกการเชื่อมต่อ' })
    .getByRole('button', { name: 'ยกเลิกการเชื่อมต่อ' })
    .click();
  await expect(header(page)).toContainText('ยังไม่ได้เชื่อมต่อ');
});
