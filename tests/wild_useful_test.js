// Useful qualities (instant death, revive, heal, analyse, drain ...) against wild card spreads and wild card shadows.
// Offline browser test. Run with node tests/wild_useful_test.js
const { chromium } = require('playwright');
const fs = require('node:fs'), path = require('node:path');
const FILE = process.env.PAGE || path.join(__dirname, '../index.html');

(async () => {
  const hook = 'window.__VPImpactV3={bind,', html = fs.readFileSync(FILE, 'utf8');
  if (!html.includes(hook)) throw Error('effect hook not found');
  const flowHook = 'window.__VP_ORE_TEST={';
  if (!html.includes(flowHook)) throw Error('flow hook not found');
  const body = html.replace(hook, 'window.__VPImpactV3={effect,bind,').replace(flowHook, flowHook + 'oreOutcome,');
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL });
  try {
    const page = await browser.newPage();
    await page.route('**/*', r => new URL(r.request().url()).href === 'http://localhost/' ? r.fulfill({ contentType: 'text/html; charset=utf-8', body }) : r.abort());
    await page.addInitScript(() => sessionStorage.setItem('vt.in', '1'));
    await page.goto('http://localhost/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof PL !== 'undefined' && window.VPWild?.summon && window.__VPImpactV3?.effect, null, { timeout: 40000 });
    const rows = await page.evaluate(async () => {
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
      t('major: neutral needs 5 + might 3, h7 fails', () => [eff(sh(), 's', ev('oreDeadly', 7, { deadlyElem: '핵열' })).deadlyOk, false]);
      t('major: h7 bless reaches down to Frost Ace (weak)', () => { const s = sh(), r = eff(s, 's', ev('oreDeadly', 7, { deadlyElem: '축복' })); return [[r.deadlyOk, r.index], [true, 2]]; });
      t('major: neutral h8 destroys one persona only', () => { const s = sh(), r = eff(s, 's', ev('oreDeadly', 8, { deadlyElem: '축복' })); return [[r.deadlyOk, s.parts.map(left).map(n => n > 0)], [true, [true, true, true, false, true]]]; });
      t('major: bless h6 on Frost Ace (weak 3 + 3) works', () => { const s = sh(), r = eff(s, 's', ev('oreDeadly', 6, { deadlyElem: '축복' })); return [[r.deadlyOk, left(s.parts[2])], [true, 0]]; });
      t('major: curse h9 on chosen Pixie (resist 7 + 3) fails', () => [eff(sh(), 's', ev('oreDeadly', 9, { deadlyElem: '주원', hitPart: 4 })).deadlyOk, false]);
      t('major: any intact part at or below the height can be chosen', () => { const s = sh(), r = eff(s, 's', ev('oreDeadly', 8, { deadlyElem: '핵열', hitPart: 0 })); return [[r.deadlyOk, r.index, s.parts.map(left).map(n => n > 0)], [true, 0, [false, true, true, true, true]]]; });
      t('major: a part above the height can not be chosen', () => { const s = sh({ power: 1 }), r = eff(s, 's', ev('oreDeadly', 6, { deadlyElem: '핵열', hitPart: 4 })); return [[r.deadlyOk, r.index < 4, left(s.parts[4]) > 0], [true, true, true]]; });
      t('major: each unique gimmick on the part adds 1 recoil', () => { const s = sh(); s.parts[3].q += ', 기믹: 가, 기믹: 나, 기믹: 가'; return [eff(s, 's', ev('oreDeadly', 8, { deadlyElem: '축복', hitPart: 3 })).recoil, 10]; });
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
      t('wild PC: chosen resisting slot survives height 6', () => [eff(pc(true), 'c', ev('oreDeadly', 6, { deadlyElem: '축복', hitPart: 1 })).deadlyOk, false]);
      t('wild PC: damage and healing survive a spread rebuild', () => { const c = pc(true); eff(c, 'c', ev('oreDeadly', 8, { deadlyElem: '핵열' })); VPWild.sync(c); const a = hps(c)[2]; eff(c, 'c', ev('oreRevive', 5)); VPWild.sync(c); return [[a, hps(c)[2]], [0, 2]]; });
      t('battle flow reads the spread while a deck persona is being edited', () => {
        const c = pc(true), tok = 'c_' + c.id; c.owner = S.settings.userId; c.room = S.settings.room = 'R'; S.chars[c.id] = c; sp(c).down = true; PL.btM = null;
        const r = plBtFind(tok, plBtModel()); const down = r && window.__VP_oreDownState(tok); delete S.chars[c.id]; S.settings.room = ''; PL.btM = null;
        return [[!!r?.P?.wildSpread, c.personas[c.ap].id, down], [true, 'A', true]];
      });
      t('ultimate revive: half of max HP + width', () => { const s = withUlt(); s.parts[0].hp = 9; s.parts[0].dmg = 9; eff(s, 's', ev('oreRevive', 5, { reviveHalf: true })); return [left(s.parts[0]), 6]; });
      t('area dice are halved only for the resisting persona', () => {
        const hitBy = (elem, part, perPart) => { const s = sh({ wildRedirect: 'off' }); s.parts.forEach(p => { p.hp = 30; p.q = ''; }); return eff(s, 's', ev('oreArea', s.parts[part].lo, { source: { elem, power: 0 }, area: { count: 5, ...(perPart ? { perPart } : {}) } })).dmg; };
        return [[hitBy('주원', 4, true), hitBy('주원', 3, true), hitBy('주원', 4, false)], [2, 5, 5]];
      });
      const kinds = ['oreCure', 'oreRefresh', 'oreRevoke', 'oreBoostPower', 'oreImmobilize', 'oreInvis', 'oreInduce', 'oreUniqueMove', 'oreSense', 'oreSenseBreak', 'oreFlight', 'oreMastery', 'oreNegotiate', 'oreAttune', 'oreCreateAdv', 'oreRecoil', 'oreDrainReady', 'oreGigantic', 'oreJinx', 'oreNavMark', 'oreNavConsume', 'oreNullify', 'oreOverdrive', 'orePolymorph', 'oreReviveTrack', 'oreSleep', 'oreStand', 'oreDown', 'oreActionEnd', 'oreRoundEnd'];
      for (const k of kinds) t('every effect runs: ' + k, () => {
        const c = pc(true), s = withUlt(), x = { partIndex: 5, recoil: 1, bossDownApproved: true, maintenance: { used: true, partIndex: 5, ailment: '압박' } };
        eff(c, 'c', ev(k, 9, { ...x, partIndex: 2 })); eff(s, 's', ev(k, 9, x));
        return [[c.personas[0].parts[0].dmg, left(s.parts[5]), s.parts.every(p => Number.isFinite(left(p))), hps(c).every(Number.isFinite)], [0, 1, true, true]];
      });
      t('nullify blocks an attack on a wild PC', () => { const c = pc(true); eff(c, 'c', ev('oreNullify', 5, { nullElem: '화염' })); const r = eff(c, 'c', ev('attack', 5, { source: { elem: '화염', power: 3 } })); return [[r.nullified, hps(c).every((h, i) => h === partHPMax(sp(c), sp(c).parts[i]))], [true, true]]; });
      // Whole action flow against an in-memory database: uses are spent, kept for the time slot and reset by the GM
      const ta = async (name, fn) => { try { const [got, want] = await fn(); out.push([JSON.stringify(got) === JSON.stringify(want), name, got, want]); } catch (e) { out.push([false, name, 'threw ' + e.stack, '']); } };
      const db = {}, snap = v => ({ val: () => v == null ? null : JSON.parse(JSON.stringify(v)) }), who = {};
      const ref = p => ({ child: k => ref(p ? p + '/' + k : k), once: async () => snap(db[p]), set: async v => { db[p] = v; }, push: async () => {}, on() {}, off() {},
        transaction: async f => { const n = f(db[p] ?? null); if (n !== undefined) { db[p] = n; if (/combatImpacts/.test(p) && !n.result && n.target) { const o = who[n.target.slice(3)]; n.result = { ...eff(o, n.target[3], { ...n, target: n.target.slice(3) }), saved: true }; } } return { committed: n !== undefined, snapshot: snap(db[p]) }; } });
      const flow = async (foe, ranks, run) => {
        const c = pc(true), ore = window.__VP_GMX_ORE.ore, old = [ore.data, FB.ref, S.settings.room, S.gm, PL.tok, PL.gmBoard, PL.room, PL.gmId, S.settings.userId];
        c.owner = PL.gmId = S.settings.userId = 'tester'; PL.room = 'R'; c.room = S.settings.room = 'R'; S.chars[c.id] = c;
        c.personas[2].parts[0].traits = [{ id: 'dead', type: '유용', name: '치명적인 힘 (핵열)', ex: ranks ? { '효과 강화': ranks } : {} }]; VPWild.sync(c);
        const P = sp(c); P.parts.forEach(p => { p.hpAdj += 90; });
        S.gm = PL.gmBoard = { shadows: [foe], by: 'tester' }; PL.tok = { ['c_' + c.id]: { on: true }, ['s_' + foe.id]: { on: true } }; PL.btM = null;
        const a0 = { actor: 'c_' + c.id, target: 's_' + foe.id, type: 'useful', label: '치명적인 힘 (핵열)', partIndex: 2, traitIndex: 0, w: 2, h: 10, mods: {}, status: 'ready' };
        for (const k in db) delete db[k]; let n = 0; const d = { active: true, epoch: 'E1', round: 1, phase: 'resolve', order: [{ id: a0.actor }, { id: a0.target }], actors: {}, queue: [] };
        ore.data = d; FB.ref = ref(''); who[a0.actor] = c; who[a0.target] = foe; c.personas.forEach(p => { p._vpBattleEpoch = 'E1'; }); foe._vpBattleEpoch = 'E1';
        const act = (x = {}) => ({ ...a0, id: 'a' + (++n), ...x }), go = a => { d.queue.push(a); PL.btM = null; return window.__VP_ORE_TEST.oreOutcome(a, d); };
        try { return await run({ c, d, act, go, info: () => window.__VP_oreBridge.deadlyInfo(act()), P }); }
        finally { delete S.chars[c.id]; [ore.data, FB.ref, S.settings.room, S.gm, PL.tok, PL.gmBoard, PL.room, PL.gmId, S.settings.userId] = old; PL.btM = null; }
      };
      const boss = o => { const s = sh(o); s.parts.forEach(p => { p.res = p.weak = ''; }); return s; };
      await ta('uses: no ranks = one use; failure spends nothing; then exhausted', () => flow(boss({ power: 1 }), 0, async x => {
        const miss = await x.go(x.act({ h: 5 })), before = x.info().left, r1 = await x.go(x.act()), after = x.info().left, r2 = await x.go(x.act());
        return [[miss.deadlyOk, before, r1.deadlyOk, after, !!r2.blocked], [false, 1, true, 0, true]]; }));
      await ta('uses: might 1 boss burns two of three uses', () => flow(boss({ power: 1 }), 2, async x => { const i0 = x.info(); await x.go(x.act()); const i1 = x.info(); return [[i0.max, i0.left, i0.cost, i1.left], [3, 3, 2, 1]]; }));
      await ta('uses: might 2 boss exhausts ranks x2 in one hit', () => flow(boss({ power: 2 }), 2, async x => { await x.go(x.act()); return [x.info().left, 0]; }));
      await ta('uses: minor shadow costs one use', () => flow(boss({ greater: false }), 2, async x => { const c = x.info().cost; await x.go(x.act()); return [[c, x.info().left], [1, 2]]; }));
      await ta('uses: ranks put into height this time are not extra uses', () => flow(boss({ power: 1 }), 2, async x => [window.__VP_oreBridge.deadlyInfo(x.act({ mods: { enhanceH: 2 } })).max, 1]));
      await ta('uses: retrying the same action is not blocked and not charged twice', () => flow(boss({ power: 1 }), 0, async x => { const a = x.act(), r1 = await x.go(a), r2 = await x.go(a); return [[r1.deadlyOk, r2.deadlyOk, Object.values(x.P.deadlySpent).map(v => v.n)], [true, true, [2]]]; }));
      await ta('uses: chosen part is destroyed and recoil hits the user', () => flow(boss({ power: 1 }), 0, async x => { const r = await x.go(x.act({ deadlyPart: 0 })), s = S.gm.shadows[0]; return [[r.index, left(s.parts[0]), x.P.parts[2].dmg], [0, 0, r.recoil]]; }));
      const cfg = v => { WB.data ||= {}; WB.data.wx ||= {}; WB.data.wx.cfg = v; };
      await ta('uses: kept in a new battle of the same time slot, back in the next slot', () => flow(boss({ power: 1 }), 0, async x => {
        const old = WB.data?.wx?.cfg; try { cfg({ date: '2026-05-01', time: '10:00' }); await x.go(x.act()); x.d.epoch = 'E2'; eff(x.c, 'c', { kind: 'oreBattleStart', epoch: 'E2' }); const same = x.info().left; cfg({ date: '2026-05-01', time: '19:00' }); return [[same, x.info().left], [0, 1]]; } finally { if (WB.data?.wx) WB.data.wx.cfg = old || {}; } }));
      await ta('uses: without a game date every battle starts fresh', () => flow(boss({ power: 1 }), 0, async x => { const old = WB.data?.wx?.cfg; try { cfg({}); await x.go(x.act()); const now = x.info().left; x.d.epoch = 'E2'; return [[now, x.info().left], [0, 1]]; } finally { if (WB.data?.wx) WB.data.wx.cfg = old || {}; } }));
      await ta('uses: GM reset', () => flow(boss({ power: 1 }), 0, async x => { await x.go(x.act()); const k = x.info(); eff(x.c, 'c', ev('oreUsesReset', 1, { epoch: 'E1', deadlyUse: { key: k.key } })); return [[k.left, x.info().left], [0, 1]]; }));
      const rev = (o = {}) => { const s = sh(o); s.parts.forEach(p => { p.hp = 10; }); s.parts[1].dmg = s.parts[3].dmg = 10; return s; };
      const reviver = x => { x.c.personas[2].parts[0].traits = [{ id: 'rv', type: '유용', name: '부활', ex: {} }]; VPWild.sync(x.c); const P = sp(x.c); [0, 1].forEach(i => { P.parts[i].dmg = partHPMax(P, P.parts[i]); }); PL.btM = null; return (y = {}) => x.act({ label: '부활', target: 'c_' + x.c.id, ...y }); };
      await ta('revive: chosen broken part, default the first one, an intact choice falls back', () => flow(rev(), 0, async x => { const mk = reviver(x), list = window.__VP_oreBridge.reviveInfo(mk()).parts.map(p => p.index), a = await x.go(mk({ revivePart: 1 })), b = await x.go(mk({ revivePart: 2 })); return [[list, a.index, b.index], [[0, 1], 1, 0]]; }));
      await ta('revive: difficulty stays for the time slot across battles, then starts over; GM reset', () => flow(rev(), 0, async x => {
        const old = WB.data?.wx?.cfg, mk = reviver(x), diff = () => window.__VP_oreBridge.reviveInfo(mk()).diff;
        try { cfg({ date: '2026-05-01', time: '10:00' }); const d0 = diff(); await x.go(mk()); const d1 = diff(); eff(x.c, 'c', { kind: 'oreBattleEnd', epoch: 'E1' }); x.d.epoch = 'E2'; eff(x.c, 'c', { kind: 'oreBattleStart', epoch: 'E2' }); const d2 = diff(); const low = await x.go(mk({ h: 2 })); cfg({ date: '2026-05-01', time: '19:00' }); const d3 = diff(); cfg({ date: '2026-05-01', time: '10:00' }); eff(x.c, 'c', ev('oreUsesReset', 1, { epoch: 'E2', deadlyUse: { key: window.__VP_oreBridge.reviveInfo(mk()).key } })); return [[d0, d1, d2, low.reviveOk, d3, diff()], [0, 3, 3, false, 0, 0]]; } finally { if (WB.data?.wx) WB.data.wx.cfg = old || {}; } }));
      await ta('revive: without a game date the difficulty starts over each battle', () => flow(rev(), 0, async x => { const old = WB.data?.wx?.cfg, mk = reviver(x); try { cfg({}); await x.go(mk()); const a = window.__VP_oreBridge.reviveInfo(mk()).diff; x.d.epoch = 'E2'; return [[a, window.__VP_oreBridge.reviveInfo(mk()).diff], [3, 0]]; } finally { if (WB.data?.wx) WB.data.wx.cfg = old || {}; } }));
      for (const [label, o, charges, want] of [['might 1 boss burns two', { power: 1 }, 3, 1], ['might 2 boss burns three', { power: 2 }, 3, 0], ['minor shadow burns one', { greater: false }, 3, 2]])
        await ta('nullify: ' + label, () => flow(boss(o), 0, async x => {
          x.P.nullify = { elem: '화염', rounds: 99, charges }; PL.btM = null; const s = S.gm.shadows[0]; s.parts[0].q = '공격(화염)';
          const r = await window.__VP_oreEvent({ ...x.act({ actor: 's_' + s.id, target: 'c_' + x.c.id }), epoch: 'E1', round: 1 }, { id: 'nul' + charges, target: 'c_' + x.c.id, kind: 'attack', w: 3, h: 5, elem: '화염' });
          return [[r.nullified, x.P.nullify?.charges || 0], [true, want]]; }));
      await ta('revive: each persona of a spread has its own difficulty', () => flow(rev(), 0, async x => {
        const mk = reviver(x); x.c.personas[1].parts[0].traits = [{ id: 'rv2', type: '유용', name: '부활', ex: {} }]; VPWild.sync(x.c); const P = sp(x.c); P.parts[1].dmg = 0; PL.btM = null; await x.go(mk());
        const info = i => window.__VP_oreBridge.reviveInfo(mk({ partIndex: i })).diff; const before = [info(2), info(1)]; x.c.wild.slots[2].pid = 'A'; x.c.wild.slots[0].pid = 'C'; VPWild.sync(x.c); PL.btM = null; return [[...before, info(0)], [3, 0, 3]]; }));
      // nullify: height against difficulty
      const nul = (elem, h, might, aff) => { const c = pc(true), P = sp(c); c.personas[2].aff = aff ? { [elem]: aff } : {}; VPWild.sync(c); eff(c, 'c', ev('oreNullify', h, { nullElem: elem })); return !!eff(c, 'c', ev('attack', 9, { source: { elem, power: 0 }, actorMight: might, hitPart: 2 })).nullified; };
      t('nullify difficulty: neutral 5, weak 7, resist 3, plus might', () => [[nul('화염', 5, 0), nul('화염', 4, 0), nul('화염', 7, 0, 'weak'), nul('화염', 6, 0, 'weak'), nul('화염', 3, 0, 'res'), nul('화염', 2, 0, 'res'), nul('화염', 10, 3, 'weak'), nul('화염', 9, 3, 'weak')], [true, false, true, false, true, false, true, false]]);
      t('nullify: a failed attempt costs nothing', () => { const c = pc(true); eff(c, 'c', ev('oreNullify', 4, { nullElem: '화염' })); eff(c, 'c', ev('attack', 9, { source: { elem: '화염', power: 0 } })); return [sp(c).nullify.charges, 1]; });
      t('nullify: all hits of one area attack cost one use', () => { const c = pc(true); eff(c, 'c', ev('oreNullify', 5, { nullElem: '화염' })); const hit = (h, attackKey) => !!eff(c, 'c', ev('oreArea', h, { attackKey, source: { elem: '화염', power: 0 }, area: { count: 2 } })).nullified; return [[hit(1, 'x'), hit(6, 'x'), hit(9, 'x'), hit(1, 'y')], [true, true, true, false]]; });
      await ta('nullify: uses are spent on the caster for the time slot and not refilled', () => flow(boss({ greater: false }), 0, async x => {
        x.c.personas[2].parts[0].traits = [{ id: 'nl', type: '유용', name: '무효화 (화염)', ex: { '효과 강화': 1 } }]; VPWild.sync(x.c); PL.btM = null; const s = S.gm.shadows[0], me = 'c_' + x.c.id;
        const mk = () => x.act({ label: '무효화 (화염)', target: me }), left = () => window.__VP_oreBridge.nullifyInfo(mk()).left; let k = 0;
        const fire = () => window.__VP_oreEvent({ ...x.act({ actor: 's_' + s.id, target: me, type: 'attack' }), epoch: 'E1', round: 1 }, { id: 'f' + (++k), target: me, kind: 'attack', w: 3, h: 5, elem: '화염' });
        const l0 = left(); await x.go(mk()); const l1 = left(); const h1 = await fire(), l2 = left(); await x.go(mk()); const refill = sp(x.c).nullify.charges; const h2 = await fire(), l3 = left(), out = await x.go(mk()), h3 = await fire();
        return [[l0, l1, !!h1.nullified, l2, refill, !!h2.nullified, l3, !!out.blocked, !!h3.nullified], [2, 2, true, 1, 1, true, 0, true, false]]; }));
      await ta('area attack flow marks wild shadows for per-persona resistance', () => flow(sh(), 0, async x => {
        x.c.personas[2].parts[0].traits = [{ id: 'ar', type: '공격', name: '', elem: '주원', ex: { '범위': 6 } }]; VPWild.sync(x.c); PL.btM = null;
        await x.go(x.act({ type: 'attack', label: '공격', w: 3 })); const e = Object.entries(db).filter(([k, v]) => /ore_area_/.test(k) && v.kind === 'oreArea').map(([, v]) => v);
        return [[e.length > 0, e.every(v => v.area.perPart === true), e.reduce((n, v) => n + v.area.count, 0)], [true, true, 8]]; }));
      await ta('ultimate persona revives with the half-HP rule', () => flow(withUlt(), 0, async x => {
        const s = S.gm.shadows.find(v => 's_' + v.id === x.act().target); s.parts[1].hp = 10; s.parts[1].dmg = 10; const i = s.parts.findIndex(p => p.wildUlt), tr = parseQualities(s.parts[i].q).traits, ti = tr.findIndex(v => /부활/.test(v.name));
        await x.go(x.act({ actor: x.act().target, label: '부활', partIndex: i, traitIndex: ti, w: 3 })); return [left(s.parts[1]), 8]; }));
      await ta('affinity table: one row per persona, without the ultimate persona; unscanned cells stay hidden', () => flow(withUlt(), 0, async () => {
        const box = document.createElement('div'); box.innerHTML = plBattleHTML(); const rows = [...box.querySelectorAll('.aff-foes .aff-sub')], main = box.querySelector('.aff-foes .aff-row:not(.aff-sub)');
        const mine = box.querySelectorAll('.aff-allies .aff-sub').length, marks = rows.map(r => r.querySelectorAll('.av.weak,.av.res').length > 0);
        PL.gmId = 'someone else'; box.innerHTML = plBattleHTML(); const hidden = box.querySelectorAll('.aff-foes .av.weak,.aff-foes .av.res').length;
        return [[rows.length, marks.every(Boolean), main.querySelectorAll('.av').length, mine, hidden], [5, true, 0, 3, 0]]; }));
      // part display: a wild card shows its personas as cards
      const el = html => { const d = document.createElement('div'); d.innerHTML = html; return d; };
      await ta('part cards: a spread shows location, arcana, affinity and the persona acting this round', () => flow(withUlt(), 0, async x => {
        const P = sp(x.c); x.d.actors = { ['c_' + x.c.id]: { actions: [{ partIndex: 2 }] } }; const v = VPWild.cards(P, 'c', 'c_' + x.c.id), rs = ranges(P);
        return [[v.length, v.map(a => a.act), v.every((a, i) => a.range === rngTxt(rs[i]).replace('-', '–')), el(VPWild.board(P, 'c', 'c_' + x.c.id)).querySelectorAll('.vpw-mk.act').length], [P.parts.length, P.parts.map((_, i) => i === 2), true, 1]]; }));
      await ta('part cards: main, broken and ultimate personas of a wild shadow are marked', () => flow(withUlt(), 0, async x => {
        const s = S.gm.shadows.find(v => v.wildCard), u = s.parts.findIndex(p => p.wildUlt); s.parts[1].dmg = 99; s.wildMain = 0; s.wildMainRound = x.d.round; s.wildEpoch = String(x.d.epoch);
        const li = [...el(VPWild.board(s, 's', 's_' + s.id)).querySelectorAll('li')], has = (i, k) => !!li[i].querySelector('.vpw-mk.' + k);
        return [[li.length, has(0, 'main'), has(1, 'dead'), has(u, 'ult'), /공격 대상 아님/.test(li[u].textContent), li[u].querySelectorAll('.vpw-h').length], [s.parts.length, true, true, true, true, 0]]; }));
      await ta('part cards: players see only what analysis revealed', () => flow(withUlt(), 0, async () => {
        const s = S.gm.shadows.find(v => v.wildCard), id = 's_' + s.id, names = s.parts.map(p => p.name), scan = PL.scan, shown = () => { PL.btM = null; const M = plBtModel(), all = [plDetailHTML('s', s.id).body, plBattleHTML(), VPWild.board(s, 's', id), s.parts.map((_, i) => VPWild.tag(s, 's', i, id)).join('')].map(h => el(h).textContent).join(' '); return names.filter(n => all.includes(n)); };
        try { PL.gmId = 'someone else'; PL.scan = {}; const none = shown(), b0 = el(VPWild.board(s, 's', id)); const k = Object.keys(VPWild.affMap(s, 's', s.parts[0]))[0]; PL.scan = { [s.id]: { el: { [k]: true } } };
          const want = names.filter((_, i) => !s.parts[i].wildUlt && VPWild.affMap(s, 's', s.parts[i])?.[k]), some = shown(), badge = [...el(VPWild.board(s, 's', id)).querySelectorAll('.vpw-af')].every(a => a.textContent.slice(2) === k), hp = el(VPWild.board(s, 's', id)).querySelectorAll('.vpw-h').length;
          PL.scan = { [s.id]: { all: true } }; const all = shown().length; return [[none.length, b0.querySelectorAll('.vpw-af,.vpw-h').length, some, badge, hp, all], [0, 0, want, true, 0, names.length]]; } finally { PL.scan = scan; } }));
      t('part cards: ordinary personas and shadows keep the old display', () => { const s = sh({ wildCard: false }), c = blankChar(); return [[VPWild.board(s, 's', 's_x'), VPWild.board(c.personas[0], 'c', 'c_x'), VPWild.tag(s, 's', 0, 's_x'), VPWild.affSum({ kind: 's', s })], ['', '', '', null]]; });
      return out;
    });
    const bad = rows.filter(r => !r[0]);
    for (const [ok, name, got, want] of rows) if (!ok || process.env.VERBOSE) console.log(ok ? 'OK  ' : 'FAIL', name, ok ? '' : 'got ' + JSON.stringify(got) + ' want ' + JSON.stringify(want));
    console.log(`${rows.length - bad.length}/${rows.length} passed`);
    if (bad.length) process.exitCode = 1;
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
