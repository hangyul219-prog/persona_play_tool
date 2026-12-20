/* Stand-in for the Firebase compat SDK (app + auth + database) that the sheet and play tool use.
   Data lives in a Cloudflare Durable Object (src/worker.js), reached over one WebSocket per page.
   The group code typed in settings is stored as firebaseConfig.apiKey and picks the group's database.
   Loaded before the app, so FB.initOnce() finds window.firebase and never loads the real SDK. */
(function () {
  "use strict";
  // ---- tree helpers: same rules as src/worker.js uses (src/tree.js); tests/shim.test.mjs checks they agree ----
  const split = p => String(p ?? "").split("/").filter(Boolean);
  function norm(v) {
    if (v === undefined || v === null) return null;
    if (typeof v !== "object") return typeof v === "number" && !isFinite(v) ? null : v;
    const out = {}; let any = false;
    for (const k in v) { const c = norm(v[k]); if (c !== null) { out[k] = c; any = true } }
    return any ? out : null;
  }
  function same(a, b) { // deep equality; the cache shares unchanged subtrees, so this only walks what changed
    if (a === b) return true;
    if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
    const ka = Object.keys(a);
    if (ka.length !== Object.keys(b).length) return false;
    for (const k of ka) if (!(k in b) || !same(a[k], b[k])) return false;
    return true;
  }
  function getIn(v, parts) {
    for (const k of parts) { if (v === null || typeof v !== "object" || !(k in v)) return null; v = v[k] }
    return v ?? null;
  }
  function setIn(root, parts, v) {
    if (!parts.length) return v;
    const base = root !== null && typeof root === "object" ? { ...root } : {};
    const [k, ...rest] = parts;
    const child = setIn(base[k] ?? null, rest, v);
    if (child === null || child === undefined) delete base[k]; else base[k] = child;
    return base;
  }
  const overlaps = (a, b) => a === b || a === "" || b === "" || a.startsWith(b + "/") || b.startsWith(a + "/");

  // ---- Firebase ordering and val() conversion ----
  const INT = /^-?(0|[1-9]\d{0,9})$/;
  const isIntKey = k => INT.test(k) && +k >= -2147483648 && +k <= 2147483647;
  function keyCmp(a, b) {
    const ia = isIntKey(a), ib = isIntKey(b);
    if (ia && ib) return +a - +b;
    if (ia) return -1; if (ib) return 1;
    return a < b ? -1 : a > b ? 1 : 0;
  }
  const rank = v => v === null ? 0 : v === false ? 1 : v === true ? 2 : typeof v === "number" ? 3 : typeof v === "string" ? 4 : 5;
  function valCmp(a, b) {
    const ra = rank(a), rb = rank(b);
    if (ra !== rb) return ra - rb;
    if (ra === 3) return a - b;
    if (ra === 4) return a < b ? -1 : a > b ? 1 : 0;
    return 0;
  }
  function toVal(v) { // fresh copy; integer-keyed objects become arrays like Firebase does
    if (v === null || typeof v !== "object") return v;
    const keys = Object.keys(v);
    let max = -1, allInt = keys.length > 0;
    for (const k of keys) { if (/^(0|[1-9]\d*)$/.test(k)) max = Math.max(max, +k); else { allInt = false; break } }
    if (allInt && keys.length * 2 > max + 1) {
      const a = new Array(max + 1).fill(null);
      for (const k of keys) a[+k] = toVal(v[k]);
      return a;
    }
    const o = {};
    for (const k of keys) o[k] = toVal(v[k]);
    return o;
  }

  // ---- query: ordered, filtered children ----
  function sortVal(q, k, v) { return q.by === "key" ? k : q.by === "value" ? v : q.by === "child" ? getIn(v, split(q.child)) : null }
  function cmpEntry(q, a, b) { // a, b: [key, sortValue]
    if (q.by === "key") return keyCmp(a[0], b[0]);
    return valCmp(a[1], b[1]) || keyCmp(a[0], b[0]);
  }
  function inBound(q, k, sv, bound, dir) { // dir 1: entry >= bound (start), -1: entry <= bound (end)
    if (!bound) return true;
    let c = q.by === "key" ? keyCmp(k, String(bound[0])) : valCmp(sv, bound[0]);
    if (c === 0 && q.by !== "key" && bound[1] != null) c = keyCmp(k, String(bound[1]));
    return dir > 0 ? c >= 0 : c <= 0;
  }
  function entries(q, data) { // -> [[key, value]] in order
    if (data === null || typeof data !== "object") return [];
    let list = Object.keys(data).map(k => [k, sortVal(q, k, data[k]), data[k]]);
    list.sort((a, b) => cmpEntry(q, a, b));
    if (q.start || q.end) list = list.filter(([k, sv]) => inBound(q, k, sv, q.start, 1) && inBound(q, k, sv, q.end, -1));
    if (q.limit) list = q.limit.last ? list.slice(Math.max(0, list.length - q.limit.n)) : list.slice(0, q.limit.n);
    return list.map(([k, , v]) => [k, v]);
  }
  const hasQuery = q => !!(q.by || q.start || q.end || q.limit);
  function view(q, data) { // value the query shows, plus child order
    if (!hasQuery(q)) return { v: data, order: data && typeof data === "object" ? Object.keys(data).sort(keyCmp) : [] };
    const list = entries(q, data);
    return { v: list.length ? Object.fromEntries(list) : null, order: list.map(e => e[0]) };
  }

  // ---- connection ----
  function Conn(key) {
    this.key = key; this.cache = null; this.complete = new Set(); this.subs = new Map();
    this.pending = new Map(); this.seq = 0; this.listeners = new Set(); this.connected = false;
    this.offset = 0; this.retry = 0; this.open();
  }
  Conn.prototype.open = function () {
    const ws = this.ws = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/api/ws?k=" + encodeURIComponent(this.key));
    ws.onmessage = e => this.onMsg(JSON.parse(e.data));
    ws.onclose = e => {
      if (this.ws !== ws) return;
      this.ws = null; this.setConnected(false);
      if (e.code === 4003) { // group code not on the server's list: retrying cannot help
        for (const x of this.pending.values()) x.fail(new Error(e.reason || "등록되지 않은 그룹 코드야."));
        return this.pending.clear();
      }
      if (e.code === 4008 && !this.told) { // the storage cannot run right now: keep retrying, but say so once
        this.told = true; console.warn("room storage unavailable:", e.reason);
        if (typeof toast === "function") toast("서버 저장소가 멈춰 있어. 살아나면 저절로 다시 연결돼. (" + e.reason + ")", 1);
      }
      setTimeout(() => this.open(), Math.min(10000, 500 * 2 ** this.retry++));
    };
  };
  Conn.prototype.raw = function (m) { if (this.connected) this.ws.send(JSON.stringify(m)) };
  Conn.prototype.call = function (m) { // acked op, resent after a reconnect until acked
    m.id = ++this.seq;
    return new Promise((ok, fail) => { this.pending.set(m.id, { m, ok, fail }); this.raw(m) });
  };
  Conn.prototype.setConnected = function (on) { this.connected = on; this.notify(".info") };
  Conn.prototype.onMsg = function (m) {
    if (m.t === "hi") {
      this.offset = m.now - Date.now(); this.retry = 0; this.told = false; this.setConnected(true);
      for (const p of this.subs.keys()) this.raw({ op: "sub", p });
      for (const x of [...this.pending.values()].sort((a, b) => a.m.id - b.m.id)) {
        // a transaction step may have been applied with its ack lost: don't repeat it, let the transaction re-read
        if (x.m.op === "cas") { this.pending.delete(x.m.id); x.fail(Object.assign(new Error("reconnected"), { retry: true })) }
        else this.raw(x.m);
      }
    } else if (m.t === "resub") { // the server woke from hibernation and lost our subscriptions; one message, so none are missed
      this.raw({ op: "subs", ps: [...this.subs.keys()] });
    } else if (m.t === "d") {
      this.cache = setIn(this.cache, split(m.p), m.v); this.reapply(); this.complete.add(m.p); this.notify(m.p);
    } else if (m.t === "w") {
      for (const [p, v] of m.ops) this.cache = setIn(this.cache, split(p), v);
      this.reapply();
      for (const [p] of m.ops) this.notify(p);
    } else if (m.t === "ack") {
      const x = this.pending.get(m.id); if (!x) return;
      this.pending.delete(m.id);
      if (!m.err) return x.ok(m);
      x.fail(new Error(m.err));
      if (x.m.op === "set" || x.m.op === "upd") // the server refused it: reload what we show so the screen stops claiming it saved
        for (const q of this.subs.keys()) if (overlaps(q, x.m.p)) this.raw({ op: "sub", p: q });
    }
  };
  // server data can be older than our own writes still in flight: lay those back on top, as Firebase does
  Conn.prototype.reapply = function () {
    for (const { m } of [...this.pending.values()].sort((a, b) => a.m.id - b.m.id)) {
      if (m.op === "set") this.cache = setIn(this.cache, split(m.p), m.v);
      else if (m.op === "upd") for (const k in m.v) this.cache = setIn(this.cache, split(m.p + "/" + k), m.v[k]);
    }
  };
  Conn.prototype.covered = function (p) {
    if (p.startsWith(".info")) return true;
    for (const c of this.complete) if (c === "" || p === c || p.startsWith(c + "/")) return true;
    return false;
  };
  Conn.prototype.data = function (p) {
    if (p === ".info/connected") return this.connected;
    if (p === ".info/serverTimeOffset") return this.offset;
    return getIn(this.cache, split(p));
  };
  Conn.prototype.sub = function (p) {
    if (p.startsWith(".info")) return;
    const n = this.subs.get(p) || 0; this.subs.set(p, n + 1);
    if (!n) this.raw({ op: "sub", p });
  };
  Conn.prototype.unsub = function (p) {
    if (p.startsWith(".info")) return;
    const n = (this.subs.get(p) || 0) - 1;
    if (n > 0) return void this.subs.set(p, n);
    this.subs.delete(p); this.complete.delete(p); this.raw({ op: "unsub", p });
    // drop data nobody listens to any more (a room left behind), unless another subscription still covers it
    if (![...this.subs.keys()].some(q => overlaps(q, p))) this.cache = setIn(this.cache, split(p), null);
  };
  Conn.prototype.local = function (p, v) { this.cache = setIn(this.cache, split(p), norm(v)); this.notify(p) };
  Conn.prototype.notify = function (p) {
    const hit = [...this.listeners].filter(L => overlaps(L.ref.path, p) || p === ".info" && L.ref.path.startsWith(".info"));
    for (const L of hit) if (L.type !== "value") this.fire(L);
    for (const L of hit) if (L.type === "value") this.fire(L);
  };
  Conn.prototype.fire = function (L) {
    if (!this.listeners.has(L) || !this.covered(L.ref.path)) return;
    const { v, order } = view(L.ref.q, this.data(L.ref.path));
    if (L.type === "value") {
      if (L.seen && same(L.last, v)) return;
      L.seen = true; L.last = v;
      return void L.cb(new Snap(L.ref.plain(), v, order));
    }
    const old = L.kids || new Map(), now = new Map(order.map(k => [k, v[k]]));
    L.kids = now;
    if (L.type === "child_removed") { for (const [k, ov] of old) if (!now.has(k)) L.cb(new Snap(L.ref.plain().child(k), ov)) }
    else order.forEach((k, i) => {
      const prev = i ? order[i - 1] : null;
      if (L.type === "child_added" && !old.has(k)) L.cb(new Snap(L.ref.plain().child(k), now.get(k)), prev);
      if (L.type === "child_changed" && old.has(k) && !same(old.get(k), now.get(k)))
        L.cb(new Snap(L.ref.plain().child(k), now.get(k)), prev);
    });
  };

  // ---- snapshot ----
  function Snap(ref, v, order) { this.ref = ref; this.key = ref.key; this._v = v ?? null; this._order = order }
  Snap.prototype.val = function () { return toVal(this._v) };
  Snap.prototype.exportVal = Snap.prototype.val;
  Snap.prototype.toJSON = Snap.prototype.val;
  Snap.prototype.exists = function () { return this._v !== null };
  Snap.prototype.child = function (p) { return new Snap(this.ref.child(p), getIn(this._v, split(p))) };
  Snap.prototype.hasChild = function (p) { return getIn(this._v, split(p)) !== null };
  Snap.prototype.hasChildren = function () { return this.numChildren() > 0 };
  Snap.prototype.numChildren = function () { return this._v && typeof this._v === "object" ? Object.keys(this._v).length : 0 };
  Snap.prototype.getPriority = function () { return null };
  Snap.prototype.forEach = function (cb) {
    if (!this._v || typeof this._v !== "object") return false;
    for (const k of this._order || Object.keys(this._v).sort(keyCmp)) if (cb(this.child(k)) === true) return true;
    return false;
  };
  Object.defineProperty(Snap.prototype, "size", { get() { return this.numChildren() } });

  // ---- reference / query ----
  const SV_TS = { ".sv": "timestamp" };
  function resolveSV(v, now) {
    if (v === null || typeof v !== "object") return v;
    if (v[".sv"] === "timestamp") return now;
    if (v[".sv"] && typeof v[".sv"] === "object" && "increment" in v[".sv"]) return v; // not used by the tools
    const o = Array.isArray(v) ? [] : {};
    for (const k in v) o[k] = resolveSV(v[k], now);
    return o;
  }
  let lastPush = 0, lastRand = [];
  function pushId() {
    const C = "-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz";
    let now = Date.now(), t = "";
    const dup = now === lastPush; lastPush = now;
    for (let i = 0; i < 8; i++) { t = C[now % 64] + t; now = Math.floor(now / 64) }
    if (!dup) lastRand = Array.from({ length: 12 }, () => Math.floor(Math.random() * 64));
    else { let i = 11; while (i >= 0 && lastRand[i] === 63) lastRand[i--] = 0; if (i >= 0) lastRand[i]++ }
    return t + lastRand.map(i => C[i]).join("");
  }
  const cb2 = (p, cb) => cb ? p.then(r => (cb(null, r), r), e => { cb(e); throw e }) : p;

  function Ref(db, path, q) { this.db = db; this.path = split(path).join("/"); this.q = q || {}; this.key = this.path ? this.path.split("/").pop() : null }
  const R = Ref.prototype;
  R.plain = function () { return new Ref(this.db, this.path) };
  Object.defineProperty(R, "ref", { get() { return this.plain() } });
  Object.defineProperty(R, "parent", { get() { return this.path ? new Ref(this.db, split(this.path).slice(0, -1).join("/")) : null } });
  Object.defineProperty(R, "root", { get() { return new Ref(this.db, "") } });
  R.child = function (p) { return new Ref(this.db, this.path + "/" + p) };
  R.toString = function () { return location.origin + "/" + this.path };
  R.toJSON = R.toString;
  R.isEqual = function (o) { return !!o && o.path === this.path && JSON.stringify(o.q) === JSON.stringify(this.q) };
  const withQ = (r, x) => new Ref(r.db, r.path, { ...r.q, ...x });
  R.orderByChild = function (c) { return withQ(this, { by: "child", child: c }) };
  R.orderByKey = function () { return withQ(this, { by: "key" }) };
  R.orderByValue = function () { return withQ(this, { by: "value" }) };
  R.orderByPriority = function () { return withQ(this, { by: null }) };
  R.startAt = function (v, k) { return withQ(this, { start: [v ?? null, k ?? null] }) };
  R.endAt = function (v, k) { return withQ(this, { end: [v ?? null, k ?? null] }) };
  R.equalTo = function (v, k) { return withQ(this, { start: [v ?? null, k ?? null], end: [v ?? null, k ?? null] }) };
  R.limitToFirst = function (n) { return withQ(this, { limit: { n, last: false } }) };
  R.limitToLast = function (n) { return withQ(this, { limit: { n, last: true } }) };

  R.on = function (type, cb, cancel, ctx) {
    if (typeof cancel === "object" && cancel) { ctx = cancel; cancel = null }
    const L = { ref: this, type, cb: ctx ? cb.bind(ctx) : cb, orig: cb, qk: JSON.stringify(this.q) };
    const c = this.db.conn;
    c.listeners.add(L); c.sub(this.path);
    queueMicrotask(() => c.fire(L));
    return cb;
  };
  R.off = function (type, cb) {
    const c = this.db.conn, qk = JSON.stringify(this.q);
    for (const L of [...c.listeners]) {
      if (L.ref.path !== this.path || L.qk !== qk || (type && L.type !== type) || (cb && L.orig !== cb)) continue;
      c.listeners.delete(L); c.unsub(this.path);
    }
  };
  R.once = function (type = "value", cb, fail) {
    const c = this.db.conn;
    let p;
    if (type === "value") {
      p = c.covered(this.path) ? Promise.resolve(c.data(this.path))
        : c.call({ op: "get", p: this.path, q: hasQuery(this.q) ? this.q : undefined }).then(m => m.v ?? null);
      p = p.then(d => { const { v, order } = view(this.q, d); return new Snap(this.plain(), v, order) });
    } else p = new Promise(ok => { const f = this.on(type, s => { this.off(type, f); ok(s) }) });
    if (cb) p.then(cb, fail || (() => { }));
    return p;
  };
  R.get = function () { return this.once("value") };
  R.set = function (v, onDone) {
    const c = this.db.conn; v = norm(resolveSV(v, Date.now() + c.offset));
    c.local(this.path, v);
    return cb2(c.call({ op: "set", p: this.path, v }).then(() => undefined), onDone);
  };
  R.update = function (obj, onDone) {
    const c = this.db.conn, now = Date.now() + c.offset, v = {};
    for (const k in obj) { v[split(k).join("/")] = norm(resolveSV(obj[k], now)) }
    for (const k in v) c.local(this.path ? this.path + "/" + k : k, v[k]);
    return cb2(c.call({ op: "upd", p: this.path, v }).then(() => undefined), onDone);
  };
  R.remove = function (onDone) { return this.set(null, onDone) };
  R.setWithPriority = function (v, _p, onDone) { return this.set(v, onDone) };
  R.setPriority = function (_p, onDone) { return cb2(Promise.resolve(), onDone) };
  R.push = function (v, onDone) {
    const r = this.child(pushId());
    const p = v === undefined ? Promise.resolve() : r.set(v, onDone);
    r.then = (a, b) => p.then(() => r.plain()).then(a, b);
    r.catch = b => p.catch(b);
    return r;
  };
  R.transaction = function (fn, onDone, _applyLocally) {
    const c = this.db.conn;
    const run = async () => {
      let cur = c.covered(this.path) ? c.data(this.path) : (await c.call({ op: "get", p: this.path })).v ?? null;
      for (let i = 0; i < 25; i++) {
        let nv = fn(toVal(cur));
        if (nv === undefined) return { committed: false, snapshot: new Snap(this.plain(), cur) };
        nv = norm(resolveSV(nv, Date.now() + c.offset));
        let r;
        try { r = await c.call({ op: "cas", p: this.path, e: cur, v: nv }) }
        catch (e) { if (!e.retry) throw e; cur = (await c.call({ op: "get", p: this.path })).v ?? null; continue }
        if (r.ok) { c.local(this.path, nv); return { committed: true, snapshot: new Snap(this.plain(), nv) } }
        cur = r.v ?? null;
      }
      throw new Error("maxretry");
    };
    const p = run();
    if (onDone) p.then(r => onDone(null, r.committed, r.snapshot), e => onDone(e, false, null));
    return p;
  };
  R.onDisconnect = function () {
    const c = this.db.conn, path = this.path, now = () => Date.now() + c.offset;
    return {
      set: v => c.call({ op: "od", p: path, v: norm(resolveSV(v, now())) }).then(() => undefined),
      remove: () => c.call({ op: "od", p: path, v: null }).then(() => undefined),
      update: obj => Promise.all(Object.keys(obj).map(k => c.call({ op: "od", p: path + "/" + k, v: norm(resolveSV(obj[k], now())) }))).then(() => undefined),
      cancel: () => c.call({ op: "odc", p: path }).then(() => undefined),
    };
  };

  // ---- firebase namespace ----
  const dbs = new Map();
  function Database(app) { this.app = app; this.conn = new Conn(String(app.options.apiKey || "")) }
  Database.prototype.ref = function (p) { return new Ref(this, p || "") };
  Database.prototype.goOffline = function () { };
  Database.prototype.goOnline = function () { };

  let uid = null;
  try { uid = localStorage.getItem("velvet.uid") } catch (e) { }
  if (!uid) { uid = "u" + Math.random().toString(36).slice(2) + Date.now().toString(36); try { localStorage.setItem("velvet.uid", uid) } catch (e) { } }
  const auth = {
    currentUser: null,
    async signInAnonymously() {
      const key = firebase.apps[0]?.options.apiKey || "";
      auth.currentUser = { uid, isAnonymous: true, getIdToken: async () => key };
      return { user: auth.currentUser };
    },
    onAuthStateChanged(cb) { queueMicrotask(() => cb(auth.currentUser)); return () => { } },
    async signOut() { auth.currentUser = null },
  };

  const firebase = window.firebase = {
    apps: [],
    initializeApp(options, name = "[DEFAULT]") {
      const app = { name, options, delete: async () => { firebase.apps = firebase.apps.filter(a => a !== app); dbs.delete(app) } };
      firebase.apps.push(app); return app;
    },
    app() { return firebase.apps[0] },
    database: Object.assign(app => {
      app = app || firebase.apps[0];
      if (!dbs.has(app)) dbs.set(app, new Database(app));
      return dbs.get(app);
    }, { ServerValue: { TIMESTAMP: SV_TS, increment: n => ({ ".sv": { increment: n } }) } }),
    auth: () => auth,
  };

  // Settings take a group code instead of a Firebase config; it is kept in the same firebaseConfig shape
  // so the tools' stored settings, namespaces (projectId) and media REST calls (databaseURL) keep working.
  window.VELVET_GROUP_CFG = function (code) {
    code = String(code || "").trim();
    if (!code) return null;
    if (code.length < 6 || code.length > 200 || /[{}]/.test(code)) throw new Error("그룹 코드는 6~200자로 정해 줘. (Firebase 설정은 이제 쓰지 않아)");
    let h = 2166136261; for (const ch of code) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0;
    return { apiKey: code, projectId: "grp-" + h.toString(36), databaseURL: location.origin + "/api/rest/" + encodeURIComponent(code) };
  };
  window.__fbshim = { norm, same, getIn, setIn, overlaps, toVal, entries, keyCmp, pushId };
})();
