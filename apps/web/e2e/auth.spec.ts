import { expect, owner, test } from './support/app';

test('without a session every page leads to the login page; logging in returns to the console', async ({
  page,
}) => {
  await page.context().clearCookies();
  await page.goto('/history');
  await expect(page).toHaveURL(/\/login\?next=%2Fhistory$/);
  await expect(page.getByRole('heading', { name: 'เข้าสู่ระบบ' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'เมนูหลัก' })).toBeHidden();

  await page.getByLabel('อีเมล').fill(owner.email);
  await page.getByLabel('รหัสผ่าน').fill('wrong-password');
  await page.getByRole('button', { name: 'เข้าสู่ระบบ', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('อีเมลหรือรหัสผ่านไม่ถูกต้อง');

  await page.getByLabel('รหัสผ่าน').fill(owner.password);
  await page.getByRole('button', { name: 'เข้าสู่ระบบ', exact: true }).click();
  await expect(page).toHaveURL(/\/history$/);
  await expect(page.getByRole('banner')).toContainText(owner.email);
  await page.goto('/rounds');
  await page.reload();
  await expect(page).toHaveURL(/\/rounds$/);

  await page.getByRole('button', { name: 'ออกจากระบบ' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto('/rounds');
  await expect(page).toHaveURL(/\/login\?next=%2Frounds$/);
});

test('a new person creates an account, then a first team, and lands in the console', async ({ page }) => {
  await page.context().clearCookies();
  await page.goto('/');
  await page.getByRole('button', { name: 'สร้างบัญชี' }).click();
  await expect(page.getByRole('heading', { name: 'สร้างบัญชี' })).toBeVisible();
  await page.getByLabel('อีเมล').fill('Somchai@Example.com');
  await page.getByLabel('รหัสผ่าน').fill('somchai-password');
  await page.getByRole('button', { name: 'สร้างบัญชี', exact: true }).click();
  await expect(page).toHaveURL(/\/teams$/);
  await expect(page.getByRole('heading', { name: 'ทีมของคุณ' })).toBeVisible();
  await expect(page.getByText('ยังไม่มีทีม')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'เมนูหลัก' })).toBeHidden();
  await page.getByLabel('ชื่อทีม').fill('ฝ่ายบริการ');
  await page.getByRole('button', { name: 'สร้างทีม' }).click();
  await expect(page).toHaveURL(/\/rounds$/);
  await expect(page.getByRole('banner')).toContainText('somchai@example.com');
  await expect(page.getByRole('banner')).toContainText('ฝ่ายบริการ');
});
