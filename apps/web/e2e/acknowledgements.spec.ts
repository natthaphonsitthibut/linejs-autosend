import { createHmac } from 'node:crypto';
import type { APIRequestContext, Page } from '@playwright/test';
import { oaSecret } from '../playwright.config';
import { expect, test } from './support/app';

const group = (n: number) => 'c' + String(n).padStart(32, '0');
/** Presses "รับทราบ" under a case card, the way LINE tells the OA: a signed postback webhook. */
async function press(request: APIRequestContext, webhook: string, ticket: string, userId: string) {
  const body = JSON.stringify({
    destination: 'U0',
    events: [
      {
        type: 'postback',
        replyToken: 'r-' + userId,
        source: { type: 'group', groupId: group(1), userId },
        timestamp: 1,
        postback: { data: 'ack:' + ticket },
      },
    ],
  });
  const res = await request.post(webhook, {
    headers: {
      'content-type': 'application/json',
      'x-line-signature': createHmac('sha256', oaSecret).update(body).digest('base64'),
    },
    data: body,
  });
  expect(res.status()).toBe(200);
}
const table = (page: Page) => page.getByRole('table', { name: 'การรับทราบเคส' });
const rows = (page: Page) =>
  table(page)
    .getByRole('row')
    .filter({ has: page.getByRole('cell') });

test('the owner sets up the team OA; presses in LINE appear on their own page, newest first, as they happen', async ({
  page,
  request,
}) => {
  await page.goto('/team');
  const oa = page.getByRole('region', { name: 'LINE OA ของทีม' });
  await oa.getByLabel('ชื่อ OA').fill('OA ฝ่ายบริการ');
  await oa.getByLabel(/^Channel secret/).fill(oaSecret);
  await oa.getByRole('button', { name: 'บันทึก LINE OA' }).click();
  const url = await oa.getByRole('textbox', { name: 'URL webhook' }).inputValue();
  expect(url).toMatch(/\/api\/oa\/\d+\/webhook$/);
  await expect(oa.getByLabel(/^Channel secret/)).toHaveValue('');
  await expect(oa).toContainText('ยังไม่มี Channel access token');
  const webhook = new URL(url).pathname;

  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'เมนูหลัก' })
    .getByRole('link', { name: /^การรับทราบ/ })
    .click();
  await expect(page).toHaveURL(/\/acknowledgements$/);
  await expect(page.getByRole('heading', { name: 'การรับทราบเคส' })).toBeVisible();
  await expect(page.getByText('ยังไม่มีการรับทราบ')).toBeVisible();

  await press(request, webhook, '6901-0042', 'U1');
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText('6901-0042');
  await expect(rows(page).first()).toContainText('ผู้ใช้ LINE');

  await press(request, webhook, '6901-0043', 'U2');
  await press(request, webhook, '6901-0043', 'U2'); // the same person again: still one row
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).first()).toContainText('6901-0043');
  await expect(rows(page).first()).toContainText(/\d\d:\d\d/);
});

test('the acknowledgements page opens directly and survives a reload', async ({ page }) => {
  await page.goto('/acknowledgements');
  await expect(page.getByRole('heading', { name: 'การรับทราบเคส' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'การรับทราบเคส' })).toBeVisible();
});
