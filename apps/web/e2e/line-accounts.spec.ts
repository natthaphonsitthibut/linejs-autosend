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

test('an editor connects with their own phone; another editor sees who connected it but cannot end it', async ({
  page,
}) => {
  await page.request.post('/api/w/1/line/accounts', { data: {} });
  const invite = async (email: string) =>
    (
      (await (
        await page.request.post('/api/w/1/invitations', { data: { email, role: 'editor' } })
      ).json()) as {
        token: string;
      }
    ).token;
  const nid = { email: 'nid@example.com', password: 'nid-password' };
  const ton = { email: 'ton@example.com', password: 'ton-password' };
  const tokens = [await invite(nid.email), await invite(ton.email)];
  const join = async (who: typeof nid, token: string) => {
    await page.request.post('/api/auth/logout');
    await page.request.post('/api/auth/signup', { data: who });
    expect((await page.request.post(`/api/invitations/${token}/accept`)).status()).toBe(200);
  };

  await join(nid, tokens[0] ?? '');
  await page.goto('/');
  await header(page).getByRole('button', { name: 'เชื่อมต่อบัญชี LINE' }).click();
  const panel = page.getByRole('region', { name: 'เชื่อมต่อบัญชี LINE' });
  await expect(panel).toContainText('เห็นรายชื่อกลุ่มทั้งหมดของบัญชีนั้น');
  await expect(header(page)).toContainText('บัญชีทดสอบ', { timeout: 15_000 });
  await expect(header(page)).toContainText('เชื่อมโดย nid@example.com');
  await expect(header(page).getByRole('button', { name: 'ยกเลิกการเชื่อมต่อ' })).toBeVisible();

  await join(ton, tokens[1] ?? '');
  await page.goto('/');
  await expect(header(page)).toContainText('เชื่อมโดย nid@example.com');
  await expect(header(page).getByRole('button', { name: 'ยกเลิกการเชื่อมต่อ' })).toHaveCount(0);
});
