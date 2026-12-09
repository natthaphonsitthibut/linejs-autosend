import type { Page } from '@playwright/test';
import { addRound, connect, expect, test } from './support/app';

// Each page has its own path: it can be opened directly, reloaded, bookmarked and reached with Back/Forward.
const nav = (page: Page) => page.getByRole('navigation', { name: 'เมนูหลัก' });

test('the home path opens the rounds page', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/rounds$/);
  await expect(page.getByRole('heading', { name: 'รอบการส่ง', level: 1 })).toBeVisible();
  await expect(nav(page).getByRole('link', { name: /^รอบการส่ง/ })).toHaveAttribute('aria-current', 'page');
});

test('the history page opens directly and survives a reload', async ({ page }) => {
  await page.goto('/history');
  await expect(page.getByRole('heading', { name: 'ประวัติการส่ง', level: 1 })).toBeVisible();
  await expect(nav(page).getByRole('link', { name: /^ประวัติการส่ง/ })).toHaveAttribute('aria-current', 'page');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'ประวัติการส่ง', level: 1 })).toBeVisible();
});

test('the menu changes the path, and Back and Forward move between pages', async ({ page }) => {
  await page.goto('/rounds');
  await nav(page)
    .getByRole('link', { name: /^ประวัติการส่ง/ })
    .click();
  await expect(page).toHaveURL(/\/history$/);
  await expect(page.getByRole('heading', { name: 'ประวัติการส่ง', level: 1 })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/rounds$/);
  await expect(page.getByRole('heading', { name: 'รอบการส่ง', level: 1 })).toBeVisible();
  await page.goForward();
  await expect(page.getByRole('heading', { name: 'ประวัติการส่ง', level: 1 })).toBeVisible();
});

test('adding and editing a round have their own paths', async ({ page }) => {
  await page.goto('/rounds');
  await connect(page);
  await page.getByRole('button', { name: 'เพิ่มรอบการส่ง' }).first().click();
  await expect(page).toHaveURL(/\/rounds\/new$/);
  await expect(page.getByRole('heading', { name: 'เพิ่มรอบการส่ง', level: 1 })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/rounds$/);

  await addRound(page, { name: 'รอบเช้า', time: '08:00', groups: [1] });
  await expect(page).toHaveURL(/\/rounds$/);
  await page
    .getByRole('row', { name: /รอบเช้า/ })
    .getByRole('button', { name: 'แก้ไข' })
    .click();
  await expect(page).toHaveURL(/\/rounds\/\d+\/edit$/);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'แก้ไขรอบการส่ง', level: 1 })).toBeVisible();
  await expect(page.getByLabel('ชื่อรอบการส่ง')).toHaveValue('รอบเช้า');
  await page.getByRole('button', { name: 'ยกเลิก', exact: true }).click();
  await expect(page).toHaveURL(/\/rounds$/);
});

test('a round that does not exist and an unknown path lead back to the rounds page', async ({ page }) => {
  await page.goto('/rounds/999/edit');
  await expect(page).toHaveURL(/\/rounds$/);
  await page.goto('/no-such-page');
  await expect(page).toHaveURL(/\/rounds$/);
});

test('API paths are not taken over by the pages', async ({ request }) => {
  const missing = await request.get('/api/no-such-thing');
  expect(missing.status()).toBe(404);
  expect(missing.headers()['content-type']).toContain('application/json');
  const page = await request.get('/history', { headers: { accept: 'text/html' } });
  expect(page.status()).toBe(200);
  expect(page.headers()['content-type']).toContain('text/html');
});
