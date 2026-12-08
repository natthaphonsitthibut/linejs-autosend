import { addRound, box, connect, expect, header, test } from './support/app';

test('tab underline sits on the header border and slides to the picked tab', async ({ page }) => {
  await page.goto('/');
  const indicator = page.locator('.tab-indicator');
  const rounds = page.getByRole('tab', { name: /^รอบการส่ง/ });
  const history = page.getByRole('tab', { name: /^ประวัติการส่ง/ });
  await expect(indicator).toHaveAttribute('data-ready', '1');
  await expect
    .poll(async () => Math.round((await box(indicator)).width))
    .toBe(Math.round((await box(rounds)).width));
  const bar = await box(page.getByRole('banner'));
  const line = await box(indicator);
  expect(Math.abs(line.y + line.height - (bar.y + bar.height))).toBeLessThan(1);

  await history.click();
  await page.waitForTimeout(90);
  const mid = (await box(indicator)).x;
  const end = (await box(history)).x;
  expect(mid, 'caught between the tabs').toBeGreaterThan((await box(rounds)).x);
  expect(mid).toBeLessThan(end);
  await expect.poll(async () => Math.round((await box(indicator)).x)).toBe(Math.round(end));
});

test('the tabs are a tab list: arrow keys move between them and show their panel', async ({ page }) => {
  await page.goto('/');
  const rounds = page.getByRole('tab', { name: /^รอบการส่ง/ });
  const history = page.getByRole('tab', { name: /^ประวัติการส่ง/ });
  await expect(rounds).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel')).toHaveCount(1);
  await rounds.focus();
  await page.keyboard.press('ArrowRight');
  await expect(history).toBeFocused();
  await expect(history).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('heading', { name: 'ประวัติการส่ง', level: 1 })).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(rounds).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('heading', { name: 'รอบการส่ง', level: 1 })).toBeVisible();
});

test('both tab headings sit at the same height, empty or not', async ({ page }) => {
  await page.goto('/');
  const heading = (name: string) => page.getByRole('heading', { name, level: 1 });
  const top = async (name: string) => Math.round((await box(heading(name))).y);
  await expect(heading('รอบการส่ง')).toBeVisible();
  const empty = await top('รอบการส่ง');
  await page.getByRole('tab', { name: /^ประวัติการส่ง/ }).click();
  await expect.poll(() => top('ประวัติการส่ง')).toBe(empty);

  await page.getByRole('tab', { name: /^รอบการส่ง/ }).click();
  await connect(page);
  await addRound(page, { name: 'รอบเช้า', time: '08:00', days: 'ทุกวัน', groups: [1] });
  await expect.poll(() => top('รอบการส่ง')).toBe(empty);
});

for (const viewport of [
  { name: 'small phone', width: 320, height: 640 },
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1440, height: 900 },
]) {
  test(`no sideways scrolling on a ${viewport.name} (${viewport.width}px)`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await connect(page);
    await addRound(page, {
      name: 'แจ้งเคสประจำวัน รอบเช้าที่มีชื่อยาวมากเป็นพิเศษ',
      time: '08:00',
      days: 'วันทำการ',
      groups: [1, 2, 3],
    });
    for (const tab of [/^รอบการส่ง/, /ประวัติการส่ง/]) {
      // Widest overflow on any frame while the tab content slides in, not just after it settles.
      const overflow = page.evaluate(
        () =>
          new Promise<number>((done) => {
            const end = performance.now() + 500;
            let worst = 0;
            const frame = () => {
              const el = document.documentElement;
              worst = Math.max(worst, el.scrollWidth - el.clientWidth);
              if (performance.now() < end) requestAnimationFrame(frame);
              else done(worst);
            };
            requestAnimationFrame(frame);
          }),
      );
      await page.getByRole('tab', { name: tab }).click();
      expect(await overflow).toBeLessThanOrEqual(0);
    }
  });
}

test('assets have hashed names so a new build is never served from cache', async ({ page }) => {
  const scripts: string[] = [];
  page.on('response', (r) => {
    if (r.url().endsWith('.js')) scripts.push(new URL(r.url()).pathname);
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'รอบการส่ง', level: 1 })).toBeVisible();
  expect(scripts.length).toBeGreaterThan(0);
  for (const s of scripts) expect(s).toMatch(/-[A-Z0-9]{8}\.js$/);
});

test('buttons keep their size when they change state', async ({ page }) => {
  await page.goto('/');
  await connect(page);
  await addRound(page, { name: 'รอบเช้า', time: '08:00', days: 'ทุกวัน', groups: [1] });
  const row = page.getByRole('row', { name: /รอบเช้า/ });
  await row.getByRole('button', { name: 'ส่งทันที' }).click();
  await row.getByRole('group', { name: 'ยืนยันการส่ง' }).getByRole('button', { name: 'ยืนยันการส่ง' }).click();
  await page.getByRole('tab', { name: /^ประวัติการส่ง/ }).click();
  await expect(page.getByRole('row').filter({ hasText: 'ส่งสำเร็จ' })).toHaveCount(1);

  const refresh = page.getByRole('button', { name: 'ปรับปรุงข้อมูล' });
  const before = await box(refresh);
  await refresh.click();
  await expect(refresh).toHaveAttribute('aria-busy', 'true');
  expect((await box(refresh)).width, 'refresh does not grow while spinning').toBe(before.width);

  const show = page.getByRole('button', { name: 'แสดงข้อความ' });
  const closed = await box(show);
  await show.click();
  const hide = page.getByRole('button', { name: 'ซ่อนข้อความ' });
  expect((await box(hide)).width, 'show/hide message keeps its width').toBe(closed.width);

  const session = header(page).getByRole('button', { name: 'การเชื่อมต่อปกติ', exact: true });
  const s1 = await box(session);
  await session.click();
  expect((await box(session)).width, 'session check keeps its width').toBe(s1.width);
});
