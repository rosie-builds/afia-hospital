const { _electron: electron } = require('playwright-core');
const path = require('path');
const fs = require('fs');

const SHOTS = '/downloads/afia-shots';
const EXPORTS = '/tmp/afia-exports';
fs.mkdirSync(SHOTS, { recursive: true });
fs.rmSync(EXPORTS, { recursive: true, force: true });
fs.mkdirSync(EXPORTS, { recursive: true });

const log = (...a) => console.log('•', ...a);

(async () => {
  const app = await electron.launch({
    executablePath: require('electron'),
    args: [path.join(__dirname, '..')],
    env: { ...process.env, AFIA_DB: process.env.AFIA_DB || '/tmp/afia-test.db', AFIA_TEST_DIR: EXPORTS, AFIA_NO_SANDBOX: '1', AFIA_NO_GPU: '1' },
    timeout: 60000
  });
  const page = await app.firstWindow({ timeout: 60000 });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.waitForSelector('.app-shell', { timeout: 30000 });
  await page.waitForTimeout(2000);
  const shot = (n) => page.screenshot({ path: `${SHOTS}/${n}.png` });
  const nav = async (id) => { await page.locator(`[data-nav="${id}"]`).click(); await page.waitForTimeout(900); };
  const toast = async () => { try { const t = await page.locator('.toast').first().innerText({ timeout: 4000 }); return t; } catch (e) { return '(no toast)'; } };

  // ---------------------------------------------------------------- dashboard
  log('dashboard stats', await page.locator('.stat').count(), '| beds', await page.locator('.bed').count());
  await shot('01-dashboard');

  // ---------------------------------------------------------------- beds
  await nav('beds');
  const bedsTotal = await page.locator('.bed').count();
  const availBefore = await page.locator('.bed.available').count();
  const occBefore = await page.locator('.bed.occupied').count();
  log('bed board: total', bedsTotal, 'available', availBefore, 'occupied', occBefore);
  await page.locator('.bed.available').first().click();
  await page.waitForSelector('.sheet');
  const targetBed = await page.locator('.sheet .bed-code, .sheet h3').first().innerText().catch(() => '');
  const sels = page.locator('.sheet select');
  await sels.nth(0).selectOption({ index: 1 });
  await sels.nth(1).selectOption({ index: 1 });
  const patientPicked = await sels.nth(0).locator('option:checked').innerText();
  log('admitting', patientPicked, 'into', targetBed);
  await page.locator('.sheet').getByRole('button', { name: 'حجز السرير لمريض' }).click();
  log('admit toast:', await toast());
  await page.waitForTimeout(900);
  const occAfter = await page.locator('.bed.occupied').count();
  log('occupied after admit:', occAfter, occAfter === occBefore + 1 ? 'OK' : 'MISMATCH');
  await shot('02-bed-board');

  // occupancy wall
  await page.getByRole('button', { name: 'شاشة الإشغال' }).click();
  await page.waitForTimeout(700);
  await shot('03-occupancy-wall');
  await page.getByRole('button', { name: 'إغلاق' }).click();
  await page.waitForTimeout(400);

  // ---------------------------------------------------------------- admissions
  await nav('admissions');
  const rowsBefore = await page.locator('table.table tbody tr').count();
  await page.locator('table.table tbody tr').first().getByRole('button', { name: 'خروج' }).click();
  await page.waitForSelector('.modal');
  await page.locator('.modal textarea').fill('تحسن الحالة، خروج بحالة مستقرة مع تعليمات المتابعة بعد أسبوع.');
  await page.getByRole('button', { name: 'تأكيد الخروج' }).click();
  log('discharge toast:', await toast());
  await page.waitForTimeout(900);
  const rowsAfter = await page.locator('table.table tbody tr').count();
  log('admissions rows', rowsBefore, '->', rowsAfter, rowsAfter === rowsBefore - 1 ? 'OK' : 'MISMATCH');
  await shot('04-admissions');

  // ---------------------------------------------------------------- emergency
  await nav('emergency');
  const waitBefore = await page.locator('.card .badge').count();
  await page.getByRole('button', { name: 'تسجيل زيارة' }).click();
  await page.waitForSelector('.modal');
  await page.locator('.modal .field').filter({ hasText: '(AR)' }).first().locator('input').fill('حسن عبد العال');
  await page.locator('.modal .field').filter({ hasText: '(EN)' }).first().locator('input').fill('Hassan Abdel-Aal');
  await page.locator('.modal .field').filter({ hasText: 'الشكوى (AR)' }).locator('input').fill('ألم شديد في الصدر');
  await page.locator('.modal .field').filter({ hasText: 'الشكوى (EN)' }).locator('input').fill('Severe chest pain');
  await page.getByRole('button', { name: '2 · حرجة' }).click();
  await page.locator('.modal').getByRole('button', { name: 'حفظ' }).click();
  log('er create toast:', await toast());
  await page.waitForTimeout(1000);
  const card = page.locator('.er-card').filter({ hasText: 'حسن عبد العال' }).first();
  log('new ER card visible:', await card.isVisible());
  await shot('05-emergency');
  await card.getByRole('button', { name: 'بدء العلاج' }).click();
  log('start treatment toast:', await toast());
  await page.waitForTimeout(900);

  // ---------------------------------------------------------------- orders
  await nav('orders');
  await page.getByRole('button', { name: 'أمر طبي جديد' }).click();
  await page.waitForSelector('.modal');
  await page.locator('.modal select').first().selectOption({ index: 1 });
  await page.locator('.modal .field').filter({ hasText: '(AR)' }).locator('input').fill('سيفترياكسون ١ جم وريد');
  await page.locator('.modal .field').filter({ hasText: '(EN)' }).locator('input').fill('Ceftriaxone 1g IV');
  await page.locator('.modal .field').filter({ hasText: 'الجرعة' }).locator('input').fill('1 g');
  await page.locator('.modal .field').filter({ hasText: 'طريقة الإعطاء' }).locator('input').fill('IV');
  await page.locator('.modal .field').filter({ hasText: 'التكرار' }).locator('input').fill('كل ١٢ ساعة');
  await page.locator('.modal select').nth(2).selectOption('stat');
  await page.locator('.modal').getByRole('button', { name: 'حفظ' }).click();
  log('order create toast:', await toast());
  await page.waitForTimeout(900);
  log('first order row:', (await page.locator('table.table tbody tr').first().innerText()).replace(/\n/g, ' | ').slice(0, 120));
  await shot('06-orders');

  // nursing tab + give
  await page.getByRole('button', { name: /مهام التمريض/ }).click();
  await page.waitForTimeout(800);
  const taskRows = await page.locator('table.table tbody tr').count();
  await page.locator('table.table tbody tr').first().getByRole('button', { name: 'إعطاء' }).click();
  log('give toast:', await toast(), '| task rows', taskRows);
  await shot('07-nursing');

  // vitals
  await page.getByRole('button', { name: 'تسجيل علامات حيوية' }).click();
  await page.waitForSelector('.modal');
  await page.locator('.modal select').first().selectOption({ index: 1 });
  const nums = page.locator('.modal input[type="number"]');
  await nums.nth(0).fill('38.4');
  await nums.nth(1).fill('104');
  await nums.nth(2).fill('22');
  await nums.nth(3).fill('96');
  await nums.nth(4).fill('145');
  await nums.nth(5).fill('92');
  await nums.nth(6).fill('6');
  await page.locator('.modal').getByRole('button', { name: 'حفظ' }).click();
  log('vitals toast:', await toast());

  // ---------------------------------------------------------------- billing
  await nav('billing');
  await page.getByRole('button', { name: 'غير مدفوعة' }).first().click();
  await page.waitForTimeout(800);
  await shot('08-billing');
  const openRows = await page.locator('table.table tbody tr').count();
  await page.locator('table.table tbody tr').first().click();
  await page.waitForSelector('.sheet');
  const balBtn = page.locator('.sheet button').filter({ hasText: 'المتبقي' }).first();
  await balBtn.click();
  await page.locator('.sheet').getByRole('button', { name: 'تسجيل دفعة' }).click();
  log('payment toast:', await toast());
  await page.waitForTimeout(1000);
  await shot('09-invoice-paid');
  await page.locator('.sheet .modal-head button').click();
  await page.waitForTimeout(500);

  // ---------------------------------------------------------------- doctors / rota
  await nav('doctors');
  await shot('10-doctors');
  await page.getByRole('button', { name: 'جدول الورديات' }).click();
  await page.waitForTimeout(900);
  const cell0 = page.locator('.rota-cell').first();
  const before = await cell0.innerText();
  await cell0.click();
  await page.waitForSelector('.modal');
  await page.getByRole('button', { name: 'ليلي' }).click();
  log('rota cell', before, '->', await toast());
  await page.waitForTimeout(900);
  const after = await page.locator('.rota-cell').first().innerText();
  log('rota cell now:', after);
  await shot('11-rota');

  // ---------------------------------------------------------------- reports
  await nav('reports');
  await page.getByRole('button', { name: 'تقرير الفواتير' }).click();
  await page.waitForTimeout(1200);
  const repRows = await page.locator('table.table tbody tr').count();
  log('report rows:', repRows);
  await shot('12-reports');
  await page.getByRole('button', { name: 'تصدير CSV' }).click();
  log('csv toast:', await toast());
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: 'تصدير PDF' }).click();
  log('pdf toast:', await toast());
  await page.waitForTimeout(1200);

  // ---------------------------------------------------------------- patients
  await nav('patients');
  await page.waitForTimeout(600);
  await page.locator('table.table tbody tr').first().click();
  await page.waitForSelector('.sheet');
  await page.waitForTimeout(700);
  await shot('13-patient-file');
  await page.locator('.sheet .modal-head button').click();

  // ---------------------------------------------------------------- english
  await page.locator('.topbar button').filter({ hasText: 'EN' }).click();
  await page.waitForTimeout(900);
  const dir = await page.evaluate(() => document.documentElement.dir);
  const h1 = await page.locator('.topbar h1').innerText();
  log('lang ->', dir, h1);
  await nav('dashboard');
  await page.waitForTimeout(900);
  await shot('14-dashboard-english');
  await page.locator('.topbar button').filter({ hasText: 'عربي' }).click();
  await page.waitForTimeout(600);

  console.log('\nERRORS:', errors.length ? errors.join('\n') : 'none');
  await app.close();

  console.log('\nEXPORTS:', fs.readdirSync(EXPORTS).join(', '));
  for (const f of fs.readdirSync(EXPORTS)) console.log('  ', f, fs.statSync(path.join(EXPORTS, f)).size, 'bytes');
})().catch((e) => { console.error('FAILED:', e); process.exit(1); });
