// Runs two fbshim.js clients against a running `wrangler dev` (default http://127.0.0.1:8787).
// usage: node tests/shim.test.mjs [baseURL]   local only: against the live site it would spend the daily write quota
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import * as tree from "../src/tree.js";

const base = new URL(process.argv[2] || "http://127.0.0.1:8787");
if (!["127.0.0.1", "localhost"].includes(base.hostname)) throw Error("run against wrangler dev, not " + base.host);
const src = readFileSync(new URL("../public/fbshim.js", import.meta.url), "utf8");
function client() {
  const store = new Map();
  const win = { location: { protocol: base.protocol, host: base.host, origin: base.origin }, WebSocket, queueMicrotask, setTimeout, console, Date, Math, JSON, Promise,
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) } };
  win.window = win;
  vm.runInNewContext(src, win);
  return win;
}
const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 3000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw Error("timeout: " + f); await wait(20) } };

// server and browser copies of the tree helpers must agree
const A = client(), B = client();
for (const v of [null, 1, "x", [1, 2, null], { a: { b: null }, c: [], d: { e: 0 } }, { b: 1, a: [{ x: 1 }] }])
  assert.equal(JSON.stringify(A.__fbshim.norm(v)), JSON.stringify(tree.norm(v)));
const rows = { a: { t: 3 }, b: { t: 1 }, 10: { t: 2 }, 2: { t: null }, c: { t: "x" } };
for (const q of [{}, { by: "child", child: "t", limit: { n: 2, last: true } }, { by: "key", start: ["b"] }, { by: "child", child: "t", start: [1, "b"], end: [3] }])
  assert.equal(JSON.stringify(A.__fbshim.entries(q, rows)), JSON.stringify(tree.entries(q, rows)));

const code = "test-" + Date.now();
for (const w of [A, B]) { w.firebase.initializeApp(w.VELVET_GROUP_CFG(code)); await w.firebase.auth().signInAnonymously() }
const da = A.firebase.database(), db = B.firebase.database();
const room = "velvet/rooms/r1";

// value listener sees the other client's writes; arrays come back as arrays
const seen = [];
db.ref(room + "/chars").on("value", s => seen.push(s.val()));
await until(() => seen.length === 1);
assert.equal(seen[0], null);
await da.ref(room + "/chars/c1").set({ name: "Ann", hp: 10, tags: ["a", "b"], t: A.firebase.database.ServerValue.TIMESTAMP });
await until(() => seen.length === 2);
assert.equal(JSON.stringify(seen[1].c1.tags), "[\"a\",\"b\"]"); // vm realm: compare as JSON
assert.equal(typeof seen[1].c1.t, "number");

// update (multi-path), child events, remove
const ev = [];
const cr = db.ref(room + "/chars");
cr.on("child_added", s => ev.push("add:" + s.key));
cr.on("child_changed", s => ev.push("chg:" + s.key));
cr.on("child_removed", s => ev.push("rm:" + s.key));
await until(() => ev.includes("add:c1"));
await da.ref(room).update({ "chars/c2": { name: "Bo" }, "chars/c1/hp": 7 });
await until(() => ev.includes("add:c2") && ev.includes("chg:c1"));
await da.ref(room + "/chars/c2").remove();
await until(() => ev.includes("rm:c2"));
cr.off();

// push + limitToLast keeps the newest, in order
const log = da.ref(room + "/log");
for (let i = 0; i < 5; i++) await log.push({ i });
const last = await db.ref(room + "/log").limitToLast(2).once("value");
const order = []; last.forEach(s => { order.push(s.val().i) });
assert.deepEqual(order, [3, 4]);

// orderByChild + startAt/endAt + limitToFirst (the play tool's talk paging)
const talk = da.ref(room + "/play/talk");
await talk.set({ a: { t: 30 }, b: { t: 10 }, c: { t: 20 }, d: { t: 40 } });
const page = await db.ref(room + "/play/talk").orderByChild("t").startAt(15).endAt(35).limitToFirst(5).once("value");
const keys = []; page.forEach(s => { keys.push(s.key) });
assert.deepEqual(keys, ["c", "a"]);

// transactions from two clients never lose an increment
const ctr = room + "/n";
await Promise.all([...Array(10)].map((_, i) => (i % 2 ? da : db).ref(ctr).transaction(v => (v || 0) + 1)));
assert.equal((await da.ref(ctr).once("value")).val(), 10);
const abort = await da.ref(ctr).transaction(() => undefined);
assert.equal(abort.committed, false);

// onDisconnect().remove() runs when the socket closes
await da.ref(room + "/typing/ann").set({ at: 1 });
await da.ref(room + "/typing/ann").onDisconnect().remove();
da.conn.ws.onclose = null; da.conn.ws.close();
await wait(500);
assert.equal((await db.ref(room + "/typing/ann").once("value")).val(), null);

// big value is split into rows and read back whole; REST shallow read works
const big = Object.fromEntries([...Array(600)].map((_, i) => ["k" + i, "x".repeat(500)]));
await db.ref("velvet/img").set(big);
assert.equal(Object.keys((await db.ref("velvet/img").once("value")).val()).length, 600);
await db.ref("velvet/img/k5").set("y");
assert.equal((await db.ref("velvet/img/k5").once("value")).val(), "y");
const rest = await (await fetch(base.origin + "/api/rest/" + encodeURIComponent(code) + "/velvet.json?shallow=true")).json();
assert.deepEqual(Object.keys(rest).sort(), ["img", "rooms"]);
const imgs = await (await fetch(base.origin + "/api/rest/" + encodeURIComponent(code) + "/velvet/img.json?shallow=true")).json();
assert.equal(Object.keys(imgs).length, 600);
assert.equal(imgs.k5, true);
assert.equal(imgs.k6, true);
await db.ref("velvet/aud/a1").set({ d: "z".repeat(200000), n: 1 }); // split into deeper rows
assert.deepEqual(await (await fetch(base.origin + "/api/rest/" + encodeURIComponent(code) + "/velvet/aud.json?shallow=true")).json(), { a1: true });

// a write made right after subscribing survives the subscription's (older) first data
const fresh = [];
db.ref("velvet/race").on("value", s => fresh.push(s.val()));
db.ref("velvet/race/a").set(1);
await until(() => fresh.length && fresh.at(-1)?.a === 1);
await wait(300);
assert.equal(fresh.at(-1)?.a, 1);

// overwriting a value that was split into many rows leaves nothing behind; writes inside a row keep siblings
await db.ref("velvet/split").set(big);
await db.ref("velvet/split").set({ small: { x: 1, y: 2 } });
await db.ref("velvet/split/small/x").set(5);
assert.equal(JSON.stringify((await db.ref("velvet/split").once("value")).val()), '{"small":{"x":5,"y":2}}');
await db.ref("velvet/split/small/y").remove();
await db.ref("velvet/split/small/x").remove();
assert.equal((await db.ref("velvet/split").once("value")).val(), null);

// a query on a path nobody subscribes to is filtered by the server
const raw = new WebSocket(base.origin.replace("http", "ws") + "/api/ws?k=" + encodeURIComponent(code));
const got = await new Promise(ok => raw.onmessage = e => { const m = JSON.parse(e.data);
  if (m.t === "hi") raw.send(JSON.stringify({ op: "get", id: 1, p: room + "/log", q: { limit: { n: 2, last: true } } })); else ok(m) });
raw.close();
assert.equal(Object.keys(got.v).length, 2);

// leaving a path frees its cached data, but keeps what another listener still needs
const fx = () => { }, fy = () => { }, cached = p => B.__fbshim.getIn(db.conn.cache, p.split("/"));
db.ref("velvet/evict").on("value", fx); db.ref("velvet/evict/a").on("value", fy);
await db.ref("velvet/evict").set({ a: { x: 1 }, b: 2 });
db.ref("velvet/evict").off("value", fx);
assert.equal(JSON.stringify(cached("velvet/evict/a")), '{"x":1}');
db.ref("velvet/evict/a").off("value", fy);
assert.equal(cached("velvet/evict/a"), null);

// "the last n" of a long list: the server sends only those, and it looks the same as cutting the whole list
const line = i => "-L" + String(i).padStart(4, "0"), lines = room + "/lines";
await db.ref(lines).set(Object.fromEntries([...Array(900)].map((_, i) => [line(i), { i, s: "x".repeat(200) }]))); // over ROW_MAX: one row each
const C = client(); C.firebase.initializeApp(C.VELVET_GROUP_CFG(code)); const dc = C.firebase.database(), sent = [];
await until(() => dc.conn.connected);
const rawC = dc.conn.raw; dc.conn.raw = function (m) { sent.push(m.op + (m.w || "")); return rawC.call(this, m) };
const win = [], gone = []; const q5 = dc.ref(lines).limitToLast(5);
q5.on("child_added", s => win.push(s.val().i)); q5.on("child_removed", s => gone.push(s.val().i));
const first = await q5.once("value"); // answered by the subscription, not by a second read
assert.deepEqual(Object.values(first.val()).map(x => x.i), [895, 896, 897, 898, 899]);
assert.deepEqual(win, [895, 896, 897, 898, 899]);
assert.deepEqual(sent, ["sub5"]);
assert.equal(Object.keys(C.__fbshim.getIn(dc.conn.cache, lines.split("/"))).length, 5); // only those came over
await db.ref(lines + "/" + line(900)).set({ i: 900 });
await until(() => win.at(-1) === 900); assert.deepEqual(gone, [895]);
await db.ref(lines + "/" + line(898)).remove(); // an older one moves up
await until(() => gone.includes(898)); await wait(700);
assert.deepEqual(Object.values((await q5.once("value")).val()).map(x => x.i), [895, 896, 897, 899, 900]);
const all = await dc.ref(lines).once("value"); // the whole list is still the whole list
assert.equal(all.numChildren(), 900);
let wide = null; dc.ref(lines).limitToLast(8).on("value", s => wide = Object.values(s.val()).map(x => x.i)); // a wider listener widens it
await until(() => wide?.length === 8); assert.deepEqual(wide, [892, 893, 894, 895, 896, 897, 899, 900]);
let full = 0; dc.ref(lines).on("value", s => full = s.numChildren()); await until(() => full === 900);
{ const w = dc.conn.ws; w.onclose({ code: 1006 }); w.onclose = null; w.close() } // the line drops; the page reconnects by itself
 await db.ref(lines + "/" + line(901)).set({ i: 901 }); // missed while away
await until(() => wide.at(-1) === 901 && full === 901, 6000); assert.equal(wide.length, 8);
// paging by key reads every line once, in order
const paged = []; for (let cur = ""; ;) {
  let k = db.ref(lines).orderByKey(); if (cur) k = k.startAt(cur);
  const s = await k.limitToFirst(101).once("value"); let end = ""; s.forEach(x => { end = x.key; if (x.key !== cur) paged.push(x.val().i) });
  if (s.numChildren() < 101) break; cur = end;
}
assert.deepEqual(paged, [...Array(902).keys()].filter(i => i !== 898));
// number-like keys sort first, and children cut into rows of their own are put back together
await db.ref(lines + "/7").set({ i: -1 });
assert.equal(Object.values((await db.ref(lines).orderByKey().limitToFirst(1).once("value")).val() || {}).filter(Boolean)[0].i, -1);
await db.ref(lines + "/7").remove();
await db.ref(lines + "/" + line(950)).set({ i: 950, big: Object.fromEntries([...Array(4)].map((_, i) => ["p" + i, "y".repeat(50000)])) });
const cutUp = Object.values((await db.ref(lines).limitToLast(2).once("value")).val());
assert.deepEqual(cutUp.map(x => x.i), [901, 950]); assert.equal(Object.keys(cutUp[1].big).length, 4);

// transactionAt: several paths at once, nothing lost between two clients, the rest of the room untouched
await db.ref(room + "/multi").set({ a: { n: 0 }, b: { n: 0, keep: 1 }, other: { x: 1 } });
let seenKeys = null;
await Promise.all([...Array(12)].map((_, i) => (i % 2 ? dc : db).ref(room + "/multi").transactionAt(["a/n", "b/n"], t => { seenKeys = Object.keys(t).join(); return { a: { n: (t.a?.n || 0) + 1 }, b: { n: (t.b?.n || 0) + 1 } } })));
assert.equal(seenKeys, "a,b");
assert.deepEqual(JSON.parse(JSON.stringify((await db.ref(room + "/multi").once("value")).val())), { a: { n: 12 }, b: { keep: 1, n: 12 }, other: { x: 1 } });
assert.equal((await db.ref(room + "/multi").transactionAt(["a/n"], () => undefined)).committed, false);
await db.ref(room + "/multi").transactionAt(["a/n", "new/deep"], t => ({ new: { deep: 5 } })); // left out = deleted
assert.equal(JSON.stringify((await db.ref(room + "/multi/a").once("value")).val()), "null");

// battle effects: "the latest n by time" comes from an index, whatever the ids are, and matches a full read
{
  const fx = room + "/play/combatImpacts", all = {};
  assert.equal((await db.ref(fx).orderByChild("at").limitToLast(5).once("value")).val(), null);
  for (let i = 0; i < 40; i++) all["ore_" + (i * 7919 % 101)] = { at: i === 7 ? 1006 : 1000 + i, kind: "x" };
  all.none = { kind: "no time" }; all.word = { at: "z" };
  for (const k in all) await db.ref(fx + "/" + k).set(all[k]);
  await db.ref(room + "2/play/combatImpacts/other").set({ at: 9999 }); // another room
  const C = client(); C.firebase.initializeApp(C.VELVET_GROUP_CFG(code)); const fresh = C.firebase.database();
  for (const q of [r => r.limitToLast(5), r => r.limitToLast(35), r => r.limitToLast(99), r => r.limitToFirst(3), r => r.startAt(1030), r => r.startAt(1010).endAt(1012), r => r.startAt(1010).limitToFirst(4)]) {
    const ref = q(fresh.ref(fx).orderByChild("at")), got = await ref.once("value"), keys = []; got.forEach(x => { keys.push(x.key) });
    assert.deepEqual([...keys], tree.entries(ref.q, all).map(e => e[0]));
  }
  const seen = []; const w5 = fresh.ref(fx).orderByChild("at").limitToLast(5), w9 = fresh.ref(fx).orderByChild("at").limitToLast(9);
  w5.on("value", x => seen.push(x.numChildren())); w9.on("value", () => { });
  const last = k => tree.entries({ by: "child", child: "at", limit: { n: k, last: true } }, all).map(e => e[0]).sort().join();
  const now = async q => Object.keys((await q.once("value")).val()).sort().join();
  assert.equal(await now(w9), last(9)); assert.equal(await now(w5), last(5));
  await db.ref(fx + "/ore_0/result").set({ ok: 1 }); // a change to one too old to be held does not show up as new
  await db.ref(fx + "/aaa").set(all.aaa = { at: 1500 }); all.ore_0.result = { ok: 1 };
  await until(() => fresh.conn.data(fx)?.aaa); assert.equal(await now(w5), last(5));
  await db.ref(fx + "/aaa").remove(); delete all.aaa; await wait(700); assert.equal(await now(w9), last(9));
  const byKey = fresh.ref(fx).limitToLast(3); byKey.on("value", () => { }); // a second order on the same list
  await until(() => fresh.conn.complete.has(fx)); assert.equal(await now(byKey), Object.keys(all).sort(tree.keyCmp).slice(-3).sort().join());
  assert.equal(await now(w5), last(5));
}
// a range of keys
for (const q of [r => r.startAt("-M00003"), r => r.endAt("-M00003"), r => r.startAt("-M00003").endAt("-M00005"), r => r.endAt("-M00006").limitToLast(3), r => r.startAt("zz")]) {
  const list = Object.fromEntries([...Array(10)].map((_, i) => ["-M0000" + i, { i }]));
  await db.ref(room + "/range").set(null); for (const k in list) await db.ref(room + "/range/" + k).set(list[k]);
  const ref = q(db.ref(room + "/range").orderByKey());
  assert.deepEqual(Object.keys((await ref.once("value")).val() || {}), tree.entries(ref.q, list).map(e => e[0]));
}
// the server tells today's use; nothing is drawn without a page
assert.equal(A.VELVET_USAGE.now.day, new Date().toISOString().slice(0, 10)); assert.ok(A.VELVET_USAGE.now.pct >= 0);

console.log("all shim tests passed");
process.exit(0);
