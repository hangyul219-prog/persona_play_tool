// Offline browser test. Run with node tests/battle_quality_test.js after installing Playwright.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL, args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== 'http://localhost') return route.abort();
      if (url.pathname === '/') return route.fulfill({ path: path.join(__dirname, '../index.html') });
      if (!/^\/assets\/[\w.-]+$/.test(url.pathname)) return route.abort();
      return route.fulfill({ path: path.join(__dirname, '..', url.pathname) });
    });
    await page.addInitScript(() => sessionStorage.setItem('vt.in', '1'));
    await page.goto('http://localhost/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.VT3D);
    await page.evaluate(() => {
      S.settings.userId = S.settings.nick = 'tester';
      S.picker = false;
      saveLocal();
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.VT3D);
    await page.evaluate(() => {
      document.querySelectorAll('#vr,.gate,#wizroot').forEach(el => el.remove());
      const title = document.querySelector('#vt');
      if (title) title.style.display = 'none';
      if (!document.querySelector('#app .pl')) plShell();
      PL.dirty.add('all');
      PL.tab = 'battle';
      PL.ui.bview = 'map';
      PL.map = { ...PL.map, stage3d: 'street' };
      plPaint();
    });
    const settled = key => page.waitForFunction(k => {
      const r = VT3D.R;
      return r.quality === k && !r.loading && !r.raf &&
        (k === 'off' ? !VT3D.on : VT3D.on && r.ready && r.stage === 'street');
    }, key, { timeout: 60000 });
    await settled('auto');
    await page.locator('[data-a=plSettings]:visible').first().click();
    await page.click('[data-a=plSetTab][data-v=etc]');
    const choices = page.locator('[data-a=vpBattleQuality]');
    assert.equal(await choices.count(), 5);
    for (const [key, w, h] of [['low',1280,720], ['medium',1600,900], ['high',1920,1080],
                               ['off',1,1], ['auto',1920,1080], ['low',1280,720]]) {
      const button = page.locator('[data-a=vpBattleQuality][data-v=' + key + ']');
      await button.click();
      await settled(key);
      assert.equal(await button.getAttribute('aria-pressed'), 'true');
      const state = await page.evaluate(() => {
        const canvas = document.getElementById('vt3d');
        return [canvas.width, canvas.height, canvas.getContext('webgl2').getError(), PL.map.stage3d];
      });
      assert.deepEqual(state, [w, h, 0, 'street'], key);
      console.log('OK', key, w, h);
    }
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.VT3D);
    assert.equal(await page.evaluate(() => VT3D.R.quality), 'low');
    assert.deepEqual(errors, []);
    console.log('OK persisted graphics preference');
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1 });
