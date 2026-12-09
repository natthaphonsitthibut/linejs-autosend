import { addRound, connect, expect, pickGroups, setTime, test } from './support/app';

test('build a round: template, tokens, preview, test send, validation, save', async ({ page }) => {
  await page.goto('/');
  await connect(page);
  await page.getByRole('button', { name: 'เพิ่มรอบการส่ง' }).first().click();
  await page.getByLabel('ชื่อรอบการส่ง').fill('แจ้งเคสประจำวัน รอบเช้า');
  await setTime(page, '08:30');
  await pickGroups(page, [1, 2]);
  const first = page.getByLabel('ข้อความสำหรับ กลุ่มทดสอบ เขต 01');
  await expect(first).toHaveValue(/^แจ้งเคส เลขที่ \{เลขที่\}/);

  const second = page.getByLabel('ข้อความสำหรับ กลุ่มทดสอบ เขต 02');
  await second.fill('เรียน {กลุ่ม} เลขที่ ');
  await second.press('End');
  const secondCard = page.getByRole('listitem').filter({ has: second });
  await secondCard.getByRole('button', { name: 'เลขที่', exact: true }).click();
  await expect(second).toHaveValue('เรียน {กลุ่ม} เลขที่ {เลขที่}');

  await secondCard.getByRole('button', { name: 'แสดงตัวอย่าง' }).click();
  await expect(secondCard.locator('.bubble')).toHaveText(/^เรียน กลุ่มทดสอบ เขต 02 เลขที่ TK-\d{8}-0830-0-01$/);

  await secondCard.getByRole('button', { name: 'ส่งทดสอบ' }).click();
  await secondCard
    .getByRole('group', { name: 'ยืนยันการส่งทดสอบ' })
    .getByRole('button', { name: 'ยืนยันการส่ง' })
    .click();
  await expect(
    page.getByRole('status').filter({ hasText: 'ส่งข้อความทดสอบไปยัง "กลุ่มทดสอบ เขต 02" แล้ว' }),
  ).toBeVisible();

  // Clear every chosen day, one by one by name, each confirmed before the next.
  const chosen = await page
    .getByRole('button', { name: /^วัน/, pressed: true })
    .evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? ''));
  for (const name of chosen) {
    const day = page.getByRole('button', { name, exact: true });
    await day.click();
    await expect(day).toHaveAttribute('aria-pressed', 'false');
  }
  await page.getByRole('button', { name: 'บันทึก', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('กรุณาเลือกวันที่ส่งอย่างน้อย 1 วัน');

  await page.getByRole('button', { name: 'วันทำการ', exact: true }).click();
  await page.getByRole('button', { name: 'บันทึก', exact: true }).click();
  const row = page.getByRole('row', { name: /แจ้งเคสประจำวัน รอบเช้า/ });
  await expect(row).toContainText('08:30');
  await expect(row).toContainText('2 กลุ่ม');
  await expect(row.getByRole('img', { name: 'วันจันทร์–วันศุกร์' })).toBeVisible();
});

test('suspend, send now, read history, delete', async ({ page }) => {
  await page.goto('/');
  await connect(page);
  await addRound(page, { name: 'รอบบ่าย', time: '14:00', days: 'ทุกวัน', groups: [1, 2] });
  const row = page.getByRole('row', { name: /รอบบ่าย/ });

  await row.getByRole('switch', { name: 'เปิดใช้งานรอบการส่ง รอบบ่าย' }).click();
  await expect(row).toContainText('ระงับการส่ง');
  await row.getByRole('switch', { name: 'เปิดใช้งานรอบการส่ง รอบบ่าย' }).click();
  await expect(row).not.toContainText('ระงับการส่ง');

  await row.getByRole('button', { name: 'ส่งทันที' }).click();
  await row.getByRole('group', { name: 'ยืนยันการส่ง' }).getByRole('button', { name: 'ยืนยันการส่ง' }).click();

  await page
    .getByRole('navigation', { name: 'เมนูหลัก' })
    .getByRole('link', { name: /^ประวัติการส่ง/ })
    .click();
  const sent = page.getByRole('row').filter({ hasText: 'ส่งสำเร็จ' });
  await expect(sent).toHaveCount(2);
  await sent.first().getByRole('button', { name: 'แสดงข้อความ' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'รหัสข้อความ LINE' })).toContainText('fake-');

  await page
    .getByRole('navigation', { name: 'เมนูหลัก' })
    .getByRole('link', { name: /^รอบการส่ง/ })
    .click();
  await row.getByRole('button', { name: 'ลบรอบการส่ง รอบบ่าย' }).click();
  await row
    .getByRole('group', { name: 'ยืนยันการลบ' })
    .getByRole('button', { name: 'ลบ', exact: true })
    .click();
  await expect(page.getByText('ยังไม่มีรอบการส่ง')).toBeVisible();
});

test('the scheduler sends a round at its minute and the history updates live', async ({ page }) => {
  test.slow();
  await page.goto('/');
  await connect(page);
  const at = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Bangkok',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(Date.now() + 65_000));
  await addRound(page, { name: 'รอบตรวจสอบเวลา', time: at, days: 'ทุกวัน', groups: [3] });
  await page
    .getByRole('navigation', { name: 'เมนูหลัก' })
    .getByRole('link', { name: /^ประวัติการส่ง/ })
    .click();
  // No reload or refresh click: the row arrives over the live feed.
  await expect(
    page.getByRole('row').filter({ hasText: 'รอบตรวจสอบเวลา' }).filter({ hasText: 'ส่งสำเร็จ' }),
  ).toBeVisible({ timeout: 130_000 });
  await expect(page.getByRole('row').filter({ hasText: 'รอบตรวจสอบเวลา' })).not.toContainText('ส่งด้วยตนเอง');
});

test('time picker: keyboard, quick times, and closing outside', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'เพิ่มรอบการส่ง' }).first().click();
  const trigger = page.getByRole('button', { name: /^เวลาส่ง / });
  await expect(trigger).toHaveAccessibleName('เวลาส่ง 08:00 น.');
  await trigger.click();
  const picker = page.getByRole('dialog', { name: 'เลือกเวลาส่ง' });
  await expect(picker.getByRole('listbox', { name: 'ชั่วโมง' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowUp');
  await expect(trigger).toHaveAccessibleName('เวลาส่ง 09:59 น.');
  await page.keyboard.press('Enter');
  await expect(picker).toBeHidden();
  await expect(trigger).toBeFocused();

  await trigger.click();
  await picker.getByRole('button', { name: '14:00' }).click();
  await expect(trigger).toHaveAccessibleName('เวลาส่ง 14:00 น.');

  await trigger.click();
  await expect(picker).toBeVisible();
  await page.getByRole('heading', { name: 'เพิ่มรอบการส่ง', level: 1 }).click();
  await expect(picker).toBeHidden();
  await trigger.click();
  await page.keyboard.press('Escape');
  await expect(picker).toBeHidden();
});

test('group combobox: search, pick several, unpick, pick all shown, keyboard', async ({ page }) => {
  await page.goto('/');
  await connect(page);
  await page.getByRole('button', { name: 'เพิ่มรอบการส่ง' }).first().click();
  const box = page.getByRole('combobox', { name: 'ค้นหาและเลือกกลุ่มปลายทาง' });
  const list = page.getByRole('listbox', { name: 'กลุ่ม LINE' });
  const cards = page.getByRole('heading', { level: 3 });

  await box.click();
  await expect(list.getByRole('option')).toHaveCount(14);
  await box.fill('เขต 1');
  await expect(list.getByRole('option')).toHaveCount(5); // 01, 10–14
  await list.getByRole('option', { name: 'กลุ่มทดสอบ เขต 12' }).click();
  await list.getByRole('option', { name: 'กลุ่มทดสอบ เขต 13' }).click();
  await expect(list.getByRole('option', { name: 'กลุ่มทดสอบ เขต 12' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(cards).toHaveText(['กลุ่มทดสอบ เขต 12', 'กลุ่มทดสอบ เขต 13']);

  await list.getByRole('option', { name: 'กลุ่มทดสอบ เขต 12' }).click();
  await expect(cards).toHaveText(['กลุ่มทดสอบ เขต 13']);

  await page.getByRole('button', { name: 'เลือกทั้งหมดที่แสดง (4)' }).click();
  await expect(cards).toHaveCount(5);

  await box.fill('เขต 07');
  await box.press('ArrowDown');
  await box.press('ArrowUp');
  await box.press('Enter');
  await expect(cards).toHaveCount(6);
  await box.press('Escape');
  await expect(list).toBeHidden();
});

test('refreshing the group list spins its icon', async ({ page }) => {
  await page.goto('/');
  await connect(page);
  await page.getByRole('button', { name: 'เพิ่มรอบการส่ง' }).first().click();
  const refresh = page.getByRole('button', { name: 'ปรับปรุงรายชื่อกลุ่ม' });
  await refresh.click();
  await expect(refresh).toHaveAttribute('aria-busy', 'true');
  await expect(refresh).toHaveClass(/spinning/);
  await expect(refresh).toHaveAttribute('aria-busy', 'false');
});

test('days clicked quickly: what is shown pressed is exactly what is saved', async ({ page }) => {
  await page.goto('/');
  await connect(page);
  await page.getByRole('button', { name: 'เพิ่มรอบการส่ง' }).first().click();
  await page.getByLabel('ชื่อรอบการส่ง').fill('รอบคลิกเร็ว');
  await pickGroups(page, [1]);
  // Monday–Friday start chosen: turn off Monday, Tuesday, Wednesday, Friday, and turn on Sunday, without pauses.
  for (const name of ['วันจันทร์', 'วันอังคาร', 'วันพุธ', 'วันศุกร์', 'วันอาทิตย์'])
    await page.getByRole('button', { name, exact: true }).click({ delay: 0 });
  const pressed = page.getByRole('button', { name: /^วัน/, pressed: true });
  await expect(pressed).toHaveCount(2);
  await expect(pressed).toHaveText(['พฤ', 'อา']);
  await page.getByRole('button', { name: 'บันทึก', exact: true }).click();
  await expect(
    page.getByRole('row', { name: /รอบคลิกเร็ว/ }).getByRole('img', { name: 'วันพฤหัสบดี วันอาทิตย์' }),
  ).toBeVisible();
});

test('a one-time round: pick a date in the calendar, then it is listed with that date and time', async ({
  page,
}) => {
  await page.goto('/');
  await connect(page);
  await page.getByRole('button', { name: 'เพิ่มรอบการส่ง' }).first().click();
  await page.getByLabel('ชื่อรอบการส่ง').fill('ประชุมใหญ่');
  await page.getByRole('button', { name: 'ครั้งเดียว', exact: true }).click();
  // Weekdays are for weekly rounds only.
  await expect(page.getByRole('button', { name: 'วันจันทร์', exact: true })).toBeHidden();
  await setTime(page, '09:00');
  await pickGroups(page, [1]);
  await page.getByRole('button', { name: 'บันทึก', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('กรุณาเลือกวันที่ส่ง');

  // The picker's button reads "เลือกวันที่ส่ง" until a date is chosen, then the date itself.
  const trigger = page.locator('[data-slot="date-picker-trigger"]').getByRole('button');
  await expect(trigger).toHaveText('เลือกวันที่ส่ง');
  await trigger.click();
  await page.getByRole('button', { name: 'เดือนถัดไป' }).click();
  await page
    .locator('[brncalendarcellbutton]:not([data-outside])')
    .getByText('15', { exact: true })
    .first()
    .click();
  await expect(trigger).toHaveText(/^\s*วัน.+ที่ 15 .+ 25\d\d\s*$/);
  await page.getByRole('button', { name: 'บันทึก', exact: true }).click();

  const row = page.getByRole('row', { name: /ประชุมใหญ่/ });
  await expect(row).toContainText(/ครั้งเดียว · .* 15 /);
  await expect(row).toContainText('09:00');
});
