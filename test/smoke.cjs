const { _electron: electron } = require('playwright-core');
const path = require('path');

(async () => {
  const app = await electron.launch({
    executablePath: require('electron'),
    args: [path.join(__dirname, '..')],
    env: { ...process.env, AFIA_DB: process.env.AFIA_DB || '/tmp/afia-test.db', AFIA_TEST_DIR: '/tmp/afia-exports', AFIA_NO_SANDBOX: '1', AFIA_NO_GPU: '1' },
    timeout: 60000
  });
  const page = await app.firstWindow({ timeout: 60000 });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.waitForSelector('.app-shell', { timeout: 30000 });
  await page.waitForTimeout(2500);
  console.log('TITLE:', await page.title());
  console.log('H1:', await page.locator('.topbar h1').first().innerText());
  console.log('STATS:', await page.locator('.stat').count());
  const vals = await page.locator('.stat-value').allInnerTexts();
  console.log('VALUES:', vals.join(' | '));
  console.log('BEDS:', await page.locator('.bed').count());
  await page.screenshot({ path: '/downloads/afia-shots/01-dashboard.png' });
  console.log('ERRORS:', errors.length ? errors.join('\n') : 'none');
  await app.close();
})().catch((e) => { console.error('FAILED:', e); process.exit(1); });
