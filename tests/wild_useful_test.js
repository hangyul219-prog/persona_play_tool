// Useful qualities (instant death, revive, heal, analyse, drain ...) against wild card spreads and wild card shadows.
// Offline browser test. Run with node tests/wild_useful_test.js
const { chromium } = require('playwright');
const fs = require('node:fs'), path = require('node:path');
const FILE = process.env.PAGE || path.join(__dirname, '../index.html');

(async () => {
  const hook = 'window.__VPImpactV3={bind,', html = fs.readFileSync(FILE, 'utf8');
  if (!html.includes(hook)) throw Error('effect hook not found');
  const body = html.replace(hook, 'window.__VPImpactV3={effect,bind,');
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL });
  try {
    const page = await browser.newPage();
    await page.route('**/*', r => new URL(r.request().url()).href === 'http://localhost/' ? r.fulfill({ contentType: 'text/html; charset=utf-8', body }) : r.abort());
    await page.addInitScript(() => sessionStorage.setItem('vt.in', '1'));
    await page.goto('http://localhost/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof PL !== 'undefined' && window.VPWild?.summon && window.__VPImpactV3?.effect, null, { timeout: 40000 });
    const rows = await page.evaluate(() => {
      const out = [], eff = window.__VPImpactV3.effect;
      const t = (name, fn) => { try { const [got, want] = fn(); out.push([JSON.stringify(got) === JSON.stringify(want), name, got, want]); } catch (e) { out.push([false, name, 'threw ' + e.message, '']); } };
      const ev = (kind, h, x = {}) => ({ kind, id: 'e' + Math.random(), match: { w: 2, h }, ...x });
      const sh = (o = {}) => Object.assign(shadowInst(DB.shadows.find(s => /^와일드 카드/.test(s.name))), o);
      const left = p => p.hp + (p.over || 0) - p.dmg;
      // two slots' worth of personas with different affinities; the user is editing a deck persona (ap = 0)
      const pc = wild => {
        const mk = (id, aff) => Object.assign(blankPersona(3), { id, name: id, arcana: '광대', aff, parts: [mkPart('본체', 10)], wild: { grade: 'base', dmg: 0 } });
        const c = blankChar(); c.info.arcana = '광대';
        c.personas = [mk('A', { 축복: 'weak' }), mk('B', { 축복: 'res' }), mk('C', {})]; c.ap = 0;
        if (wild) { c.wild = { on: true, redirect: 'off', slots: [['s1', 4, 'A'], ['s2', 3, 'B'], ['s3', 3, 'C']].map(([id, hits, pid]) => ({ id, hits, pid })) }; VPWild.sync(c); }
        return c;
      };
      const sp = c => c.personas.find(p => p.wildSpread) || c.personas[c.ap], hps = c => sp(c).parts.map(p => partHP(sp(c), p));

      // instant death on a wild card shadow (major shadow, might 3): each persona has its own affinity
      t('major: ice on Pascal (weak 3 + might 3) h1 fails', () => [eff(sh(), 's', ev('oreDeadly', 1, { deadlyElem: '빙결' })).deadlyOk, false]);
      t('major: neutral needs 5 + might 3, h7 fails', () => [eff(sh(), 's', ev('oreDeadly', 7, { deadlyElem: '축복' })).deadlyOk, false]);
      t('major: neutral h8 destroys one persona only', () => { const s = sh(), r = eff(s, 's', ev('oreDeadly', 8, { deadlyElem: '축복' })); return [[r.deadlyOk, s.parts.map(left).map(n => n > 0)], [true, [true, true, true, false, true]]]; });
      t('major: bless h6 on Frost Ace (weak 3 + 3) works', () => { const s = sh(), r = eff(s, 's', ev('oreDeadly', 6, { deadlyElem: '축복' })); return [[r.deadlyOk, left(s.parts[2])], [true, 0]]; });
      t('major: curse h9 on Pixie (resist 7 + 3) fails', () => [eff(sh(), 's', ev('oreDeadly', 9, { deadlyElem: '주원' })).deadlyOk, false]);
      t('major: recoil = (might + 1) x hit locations', () => [eff(sh(), 's', ev('oreDeadly', 8, { deadlyElem: '축복' })).recoil, 8]);
      t('major might 1: physical on Cu Chulainn (resist 7 + 1) h8 works', () => [eff(sh({ power: 1 }), 's', ev('oreDeadly', 8, { deadlyElem: '물리' })).deadlyOk, true]);
      const withUlt = o => { const s = sh(o); s.wildRage = 10; S.gm = { shadows: [s] }; VPWild.summon(s); return s; };
      t('minor wild shadow: dies whole, ultimate persona not counted in recoil', () => { const s = withUlt({ greater: false }), r = eff(s, 's', ev('oreDeadly', 5, { deadlyElem: '핵열' })); return [[r.deadlyOk, r.recoil, s.parts.some(p => left(p) > 0)], [true, 10, false]]; });
      t('ultimate persona alone does not keep the shadow alive', () => { const s = withUlt(); s.parts.forEach((p, i) => { if (i < 5) p.dmg = i ? p.hp : p.hp - 1; }); eff(s, 's', ev('oreRawDamage', 1, { rawPart: 0, rawDamage: 5 })); return [s.parts.some(p => left(p) > 0), false]; });
      t('ultimate persona can not be hit by raw damage', () => { const s = withUlt(); eff(s, 's', ev('oreRawDamage', 1, { rawPart: 5, rawDamage: 1 })); return [left(s.parts[5]), 1]; });
      t('shadow revive restores width, skips the ultimate persona', () => { const s = withUlt(); s.parts[1].dmg = s.parts[1].hp; const r = eff(s, 's', ev('oreRevive', 5)); return [[r.index, left(s.parts[1])], [1, 2]]; });
      t('shadow heal of one persona', () => { const s = sh(); s.parts[2].dmg = 5; eff(s, 's', ev('heal', 1, { heal: { part: 2, amount: 3, per: 2, spend: 1 } })); return [s.parts.map(p => p.dmg), [0, 0, 2, 0, 0]]; });
      t('analyse finds weaknesses of the personas', () => { const r = eff(sh(), 's', ev('oreAnalyze', 5, { analysisKind: 'weak' })); return [[...r.revealed].sort(), ['빙결', '주원', '축복', '화염'].sort()]; });
      t('ordinary major shadow keeps its shared affinity', () => { const s = sh({ wildCard: false, weak: '축복', power: 1 }); s.parts.forEach(p => { p.res = p.weak = ''; }); return [eff(s, 's', ev('oreDeadly', 4, { deadlyElem: '축복' })).deadlyOk, true]; });

      // player side
      for (const wild of [false, true]) {
        const tag = wild ? 'wild PC' : 'normal PC';
        t(tag + ': instant death empties the hit part', () => { const c = pc(wild); const r = eff(c, 'c', ev('oreDeadly', 8, { deadlyElem: '핵열' })), i = wild ? 2 : 0; return [[r.deadlyOk, hps(c)[i], c.personas[0].parts[0].dmg > 0], [true, 0, !wild]]; });
        t(tag + ': instant death recoil = hit locations of the part', () => [eff(pc(wild), 'c', ev('oreDeadly', 8, { deadlyElem: '핵열' })).recoil, wild ? 3 : 10]);
        t(tag + ': revive restores width + heal ranks, not everything', () => { const c = pc(wild), P = sp(c), p = P.parts[wild ? 1 : 0]; P.parts.forEach(q => { q.hpAdj = (q.hpAdj || 0) + 20; }); p.dmg = partHPMax(P, p); const r = eff(c, 'c', ev('oreRevive', 5, { healRanks: 1 })); return [[r.reviveOk, partHP(P, p)], [true, 3]]; });
        t(tag + ': quick heal (drain)', () => { const c = pc(wild), P = sp(c); P.parts[0].dmg = 1; eff(c, 'c', ev('oreQuickHeal', 1, { amount: 3 })); return [P.parts[0].dmg, 0]; });
        t(tag + ': heal revives a broken part', () => { const c = pc(wild), P = sp(c), p = P.parts[0]; p.dmg = partHPMax(P, p); eff(c, 'c', ev('heal', 1, { heal: { part: 0, amount: 2, per: 2, spend: 1 } })); return [partHP(P, p), 1]; });
      }
      t('wild PC: weak slot dies at height 3', () => { const c = pc(true); return [[eff(c, 'c', ev('oreDeadly', 3, { deadlyElem: '축복' })).deadlyOk, hps(c)[0]], [true, 0]]; });
      t('wild PC: resisting slot survives height 6', () => [eff(pc(true), 'c', ev('oreDeadly', 6, { deadlyElem: '축복' })).deadlyOk, false]);
      t('wild PC: damage and healing survive a spread rebuild', () => { const c = pc(true); eff(c, 'c', ev('oreDeadly', 8, { deadlyElem: '핵열' })); VPWild.sync(c); const a = hps(c)[2]; eff(c, 'c', ev('oreRevive', 5)); VPWild.sync(c); return [[a, hps(c)[2]], [0, 2]]; });
      t('battle flow reads the spread while a deck persona is being edited', () => {
        const c = pc(true), tok = 'c_' + c.id; c.owner = S.settings.userId; c.room = S.settings.room = 'R'; S.chars[c.id] = c; sp(c).down = true; PL.btM = null;
        const r = plBtFind(tok, plBtModel()); const down = r && window.__VP_oreDownState(tok); delete S.chars[c.id]; S.settings.room = ''; PL.btM = null;
        return [[!!r?.P?.wildSpread, c.personas[c.ap].id, down], [true, 'A', true]];
      });
      const kinds = ['oreCure', 'oreRefresh', 'oreRevoke', 'oreBoostPower', 'oreImmobilize', 'oreInvis', 'oreInduce', 'oreUniqueMove', 'oreSense', 'oreSenseBreak', 'oreFlight', 'oreMastery', 'oreNegotiate', 'oreAttune', 'oreCreateAdv', 'oreRecoil', 'oreDrainReady', 'oreGigantic', 'oreJinx', 'oreNavMark', 'oreNavConsume', 'oreNullify', 'oreOverdrive', 'orePolymorph', 'oreReviveTrack', 'oreSleep', 'oreStand', 'oreDown', 'oreActionEnd', 'oreRoundEnd'];
      for (const k of kinds) t('every effect runs: ' + k, () => {
        const c = pc(true), s = withUlt(), x = { partIndex: 5, recoil: 1, bossDownApproved: true, maintenance: { used: true, partIndex: 5, ailment: '압박' } };
        eff(c, 'c', ev(k, 9, { ...x, partIndex: 2 })); eff(s, 's', ev(k, 9, x));
        return [[c.personas[0].parts[0].dmg, left(s.parts[5]), s.parts.every(p => Number.isFinite(left(p))), hps(c).every(Number.isFinite)], [0, 1, true, true]];
      });
      t('nullify blocks an attack on a wild PC', () => { const c = pc(true); eff(c, 'c', ev('oreNullify', 5, { nullElem: '화염' })); const r = eff(c, 'c', ev('attack', 5, { source: { elem: '화염', power: 3 } })); return [[r.nullified, hps(c).every((h, i) => h === partHPMax(sp(c), sp(c).parts[i]))], [true, true]]; });
      return out;
    });
    const bad = rows.filter(r => !r[0]);
    for (const [ok, name, got, want] of rows) if (!ok || process.env.VERBOSE) console.log(ok ? 'OK  ' : 'FAIL', name, ok ? '' : 'got ' + JSON.stringify(got) + ' want ' + JSON.stringify(want));
    console.log(`${rows.length - bad.length}/${rows.length} passed`);
    if (bad.length) process.exitCode = 1;
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
