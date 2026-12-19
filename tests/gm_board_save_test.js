// A GM board save must touch only rooms/<room>/gm. A transaction on the room itself rewrites every chat line
// (about 3,000 row writes per HP click in a room with 1,500 lines; the free plan allows 100,000 a day).
// Offline browser test with a recording stand-in for the database. Run with node tests/gm_board_save_test.js
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL });
  try {
    const page = await browser.newPage();
    await page.route('**/*', route => new URL(route.request().url()).href === 'http://localhost/'
      ? route.fulfill({ path: path.join(__dirname, '../index.html') }) : route.abort());
    await page.addInitScript(() => sessionStorage.setItem('vt.in', '1'));
    await page.goto('http://localhost/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof PL !== 'undefined' && typeof gmSave === 'function' && window.__VP_ORE_TEST);
    let n = 0; // every run writes a new memo: an unchanged board keeps the server's value
    const run = (me, holder, by) => page.evaluate(async ([me, holder, by, memo]) => {
      const tree = { gm: { by, notes: 'server', shadows: [] }, play: { gm: holder, talk: { a: 1 } } }, paths = [];
      const at = p => p.split('/').filter(Boolean).reduce((o, k) => o?.[k], tree) ?? null;
      const ref = p => ({
        child: q => ref(p ? p + '/' + q : q),
        once: async () => ({ val: () => at(p) }),
        transaction: async fn => {
          paths.push(p); const next = fn(structuredClone(at(p)));
          if (next === undefined) return { committed: false, snapshot: { val: () => at(p) } };
          if (p) tree[p] = next; else Object.assign(tree, next);
          return { committed: true, snapshot: { val: () => structuredClone(next) } };
        },
      });
      S.settings.userId = S.settings.nick = me; S.settings.room = 'R'; PL.gmId = me;
      FB.ref = ref(''); FB.db = {};
      S.gm = { shadows: [], notes: memo };
      await gmSave();
      const out = { paths, notes: tree.gm.notes, by: tree.gm.by, talk: tree.play.talk };
      FB.ref = FB.db = null;
      return out;
    }, [me, holder, by, 'mine' + ++n]);
    assert.deepEqual(await run('gm', 'gm', 'gm'), { paths: ['gm'], notes: 'mine1', by: 'gm', talk: { a: 1 } });
    // the server says someone else holds the seat now: nothing is written
    assert.equal((await run('gm', 'other', 'gm')).notes, 'server');
    // no seat recorded: the last board owner may save, others may not
    assert.equal((await run('gm', null, 'gm')).notes, 'mine3');
    assert.equal((await run('gm', null, 'other')).notes, 'server');
    console.log('ok');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
