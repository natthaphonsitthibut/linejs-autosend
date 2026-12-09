import { expect, owner, team, test } from './support/app';

const dao = { email: 'dao@example.com', password: 'dao-password' };

test('the owner invites a member by link; they sign up with that e-mail, join and see the team', async ({
  page,
}) => {
  await page.request.post('/api/w/1/schedules', {
    data: {
      name: 'รอบเช้า',
      kind: 'weekly',
      date: null,
      time: '08:00',
      days: [1, 2, 3, 4, 5],
      enabled: true,
      targets: [{ groupId: 'c' + '1'.padStart(32, '0'), groupName: 'เขต 1', message: 'เคส {เลขที่}' }],
    },
  });
  await page.goto('/team');
  await expect(page.getByRole('heading', { name: `ทีม ${team}` })).toBeVisible();
  await page.getByLabel('อีเมลผู้ได้รับเชิญ').fill(dao.email);
  await page.getByRole('button', { name: 'สร้างลิงก์เชิญ' }).click();
  const link = await page.getByRole('textbox', { name: 'ลิงก์คำเชิญ' }).inputValue();
  expect(link).toMatch(/\/invite\/[\w-]{43}$/);
  await expect(page.getByRole('list', { name: 'คำเชิญที่รอตอบรับ' })).toContainText(dao.email);

  await page.getByRole('button', { name: 'ออกจากระบบ' }).click();
  // Logging out reloads the page: let it land before opening the link, or the reload would win.
  await expect(page).toHaveURL(/\/login$/);
  await page.goto(link);
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByRole('button', { name: 'สร้างบัญชี' }).click();
  await page.getByLabel('อีเมล').fill(dao.email);
  await page.getByLabel('รหัสผ่าน').fill(dao.password);
  await page.getByRole('button', { name: 'สร้างบัญชี', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'คำเชิญเข้าร่วมทีม' })).toBeVisible();
  await expect(page.getByText(`คุณได้รับเชิญเข้าร่วมทีม ${team} ในบทบาท ผู้แก้ไข`)).toBeVisible();
  await page.getByRole('button', { name: 'เข้าร่วมทีม' }).click();

  await expect(page).toHaveURL(/\/rounds$/);
  await expect(page.getByRole('banner')).toContainText(team);
  await expect(page.getByRole('row', { name: /รอบเช้า/ })).toBeVisible();
  await page.getByRole('link', { name: 'ทีม', exact: true }).click();
  const members = page.getByRole('table', { name: 'สมาชิก' });
  await expect(members).toContainText(owner.email);
  await expect(members).toContainText(dao.email);
});

test('a viewer reads the rounds and history but sees no button that changes or sends', async ({ page }) => {
  await page.request.post('/api/w/1/schedules', {
    data: {
      name: 'รอบเช้า',
      kind: 'weekly',
      date: null,
      time: '08:00',
      days: [1, 2, 3, 4, 5],
      enabled: true,
      targets: [{ groupId: 'c' + '1'.padStart(32, '0'), groupName: 'เขต 1', message: 'เคส {เลขที่}' }],
    },
  });
  const res = await page.request.post('/api/w/1/invitations', { data: { email: dao.email, role: 'viewer' } });
  const made = (await res.json()) as { token: string };
  await page.request.post('/api/auth/logout');
  await page.request.post('/api/auth/signup', { data: dao });
  expect((await page.request.post(`/api/invitations/${made.token}/accept`)).status()).toBe(200);

  await page.goto('/rounds');
  const row = page.getByRole('row', { name: /รอบเช้า/ });
  await expect(row).toBeVisible();
  await expect(row.getByRole('button', { name: 'แก้ไข' })).toHaveCount(0);
  await expect(row.getByRole('button', { name: 'ส่งทันที' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'เพิ่มรอบการส่ง' })).toHaveCount(0);
  await expect(row.getByRole('switch')).toBeDisabled();
  await page.goto('/rounds/new');
  await expect(page).toHaveURL(/\/rounds$/);
  await page.getByRole('link', { name: 'ทีม', exact: true }).click();
  await expect(page.getByText('บทบาทของคุณ: ผู้ดู')).toBeVisible();
  await expect(page.getByRole('button', { name: 'สร้างลิงก์เชิญ' })).toHaveCount(0);
});

test('the owner deletes the team and restores it from the bin', async ({ page }) => {
  await page.goto('/team');
  await page.getByRole('button', { name: 'ลบทีม', exact: true }).click();
  await page.getByRole('button', { name: 'ยืนยันลบทีม' }).click();
  await expect(page).toHaveURL(/\/teams$/);
  await expect(page.getByText('ยังไม่มีทีม')).toBeVisible();
  const bin = page.getByRole('region', { name: 'ทีมที่ลบแล้ว' });
  await expect(bin).toContainText(team);
  await bin.getByRole('button', { name: `กู้คืนทีม ${team}` }).click();
  await expect(bin).toBeHidden();
  await expect(page.getByRole('list', { name: 'ทีมที่เป็นสมาชิก' })).toContainText(team);
  await page.goto('/rounds');
  await expect(page.getByRole('heading', { name: 'รอบการส่ง' })).toBeVisible();
});
