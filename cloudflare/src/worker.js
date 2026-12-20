// Realtime JSON tree for the VELVET tools: a small stand-in for the Firebase Realtime Database.
// One Durable Object per group code. Static files (sheet at /, play tool at /play/) are served as assets.
import { DurableObject } from "cloudflare:workers";
import { norm, canon, getIn, setIn, split, overlaps, queryValue, isIntKey } from "./tree.js";

// A stored object is cut into child rows once its JSON passes this size, so a small write rewrites ~1 row
// (the free plan allows 100k row writes a day) and no row nears SQLite's 8 MB cap.
const ROW_MAX = 128 * 1024;
// The free plan's daily limits: rows read, rows written. They are for the whole account and reset at 00:00 UTC.
const DAY = [5e6, 1e5];
// Battle effects have ids that do not sort by time, so "the latest 200" needs an index; only those rows are in it.
const ROOMOF = "substr(p,1,instr(p,'/combatImpacts/'))", AT = "json_extract(v,'$.at')", ISFX = "instr(p,'/combatImpacts/')>0";
const keyOk = k => typeof k === "string" && k.length >= 6 && k.length <= 200;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    // /api/ws?k=KEY · /api/rest/KEY/path.json
    const m = url.pathname.match(/^\/api\/(ws|rest)(?:\/([^/]+))?(\/.*)?$/);
    if (!m) return new Response("not found", { status: 404 });
    const key = m[1] === "ws" ? url.searchParams.get("k") : decodeURIComponent(m[2] || "");
    if (!keyOk(key)) return new Response("bad group code", { status: 400 });
    // GROUPS (a secret, comma-separated): only these codes get storage, so a stranger cannot spend the account's
    // daily write quota; unset in local dev. A WebSocket is closed with 4003 so the page can say why.
    // An entry "alias=code" lets the alias open the same storage as code.
    const hit = env.GROUPS && env.GROUPS.split(",").map(s => s.trim().split("=")).find(e => e[0] === key);
    if (env.GROUPS && !hit) {
      if (m[1] !== "ws") return new Response("unknown group code", { status: 403 });
      const [client, server] = Object.values(new WebSocketPair());
      server.accept(); server.close(4003, "등록되지 않은 그룹 코드야.");
      return new Response(null, { status: 101, webSocket: client });
    }
    // When the storage object cannot run at all (a daily limit of the free plan, or a crash on start), say why.
    // Left uncaught, the visitor only sees "error code: 1101" and the page retries in silence.
    try { return await env.GROUP.get(env.GROUP.idFromName("g:" + (hit?.[1] || key))).fetch(req) }
    catch (e) {
      const why = String(e?.message || e);
      if (m[1] !== "ws") return new Response("storage unavailable: " + why, { status: 503, headers: { "Cache-Control": "no-store" } });
      const [client, server] = Object.values(new WebSocketPair());
      server.accept(); server.close(4008, why.slice(0, 100)); // a close reason holds at most 123 bytes
      return new Response(null, { status: 101, webSocket: client });
    }
  },
};

export class Group extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.limits = env.LIMITS ? env.LIMITS.split(",").map(Number) : DAY;
    this.use = { day: "", r: 0, w: 0 }; this.unsaved = [0, 0]; this.told = 0;
    // create only when missing: even a no-op CREATE fails once the daily write quota is used up, and reads must keep working
    const has = new Set(this.x("SELECT name FROM sqlite_master").map(r => r.name));
    if (!has.has("t"))
      this.x("CREATE TABLE t(p TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID"); // one b-tree: one row written per write
    this.fxIndex = has.has("t_fx");
    const u = has.has("u") && this.x("SELECT day,r,w FROM u")[0];
    if (u && u.day === this.use.day) { this.use.r += u.r; this.use.w += u.w }
    this.told = this.step();
    this.subs = new Map(); // ws -> Set(path); lost on hibernation, so sockets are asked to resend theirs
    for (const ws of ctx.getWebSockets()) try { ws.send('{"t":"resub"}') } catch (e) { }
  }

  // ---- storage: rows hold JSON at paths; no row path is an ancestor of another ----
  x(q, ...b) { const c = this.sql.exec(q, ...b), r = c.toArray(); this.count(c.rowsRead, c.rowsWritten); return r }
  // ---- today's use, so the GM hears of a limit before it stops the room. Only this group's storage is counted. ----
  count(r, w) {
    const day = new Date().toISOString().slice(0, 10), u = this.use;
    if (u.day !== day) { this.use = { day, r, w }; this.unsaved = [r, w]; this.told = 0 }
    else { u.r += r; u.w += w; this.unsaved[0] += r; this.unsaved[1] += w }
    // kept in memory and saved at most every 15 s; the timer also keeps the object awake until then
    if (!this.saving && !this.timer && (this.unsaved[1] || this.unsaved[0] >= 50)) this.timer = setTimeout(() => this.saveUse(), 15000);
    const s = this.step();
    if (s > this.told) {
      this.told = s;
      for (const ws of this.ctx.getWebSockets()) try { ws.send(JSON.stringify({ t: "use", use: this.usage() })) } catch (e) { }
    }
  }
  usage() {
    const r = this.use.r / this.limits[0], w = this.use.w / this.limits[1];
    return { day: this.use.day, pct: Math.floor(Math.max(r, w) * 100), of: w > r ? "w" : "r" };
  }
  step() { const p = this.usage().pct; return p >= 50 ? Math.floor(p / 5) * 5 : 0 } // told again at every 5% from 50% on
  saveUse() {
    this.timer = null; this.saving = true; // saving counts too, but must not start the next save
    try {
      this.x("CREATE TABLE IF NOT EXISTS u(k INTEGER PRIMARY KEY, day TEXT, r INTEGER, w INTEGER)");
      this.x("INSERT INTO u VALUES(1,?,?,?) ON CONFLICT(k) DO UPDATE SET day=excluded.day,r=excluded.r,w=excluded.w", this.use.day, this.use.r, this.use.w);
      this.unsaved = [0, 0];
    } catch (e) { } // over the limit: nothing can be written until the reset
    this.saving = false;
  }
  row(p) { return this.x("SELECT v FROM t WHERE p=?", p)[0]?.v }
  ancestorRow(p) { // nearest row at p or above it
    const parts = split(p);
    for (let i = parts.length; i >= 0; i--) {
      const a = parts.slice(0, i).join("/"), v = this.row(a);
      if (v !== undefined) return { p: a, v: JSON.parse(v), rel: parts.slice(i) };
    }
    return null;
  }
  below(p) {
    return p === "" ? this.x("SELECT p,v FROM t")
      : this.x("SELECT p,v FROM t WHERE p>? AND p<?", p + "/", p + "0");
  }
  get(p) {
    p = split(p).join("/");
    const a = this.ancestorRow(p);
    if (a) return getIn(a.v, a.rel);
    let out = null; // built in place: setIn copies along the path, which is quadratic over thousands of rows
    const base = split(p).length;
    for (const r of this.below(p)) {
      const parts = split(r.p).slice(base), last = parts.pop();
      let o = out ??= {};
      for (const k of parts) o = o[k] ??= {};
      o[last] = JSON.parse(r.v);
    }
    return out;
  }
  // get(p) narrowed by a query. A range of keys, its first or last n, or battle effects by time are read straight from
  // their rows (the free plan allows 5M row reads a day, and a room's chat has thousands); any other query reads all of p.
  query(p, q) {
    if (!q) return this.get(p);
    p = split(p).join("/");
    const all = () => queryValue(q, this.get(p)), n = q.limit?.n;
    const fx = q.by === "child" && q.child === "at" && p.endsWith("/combatImpacts");
    const plain = b => !b || (fx ? typeof b[0] === "number" && b[1] == null : typeof b[0] === "string" && !isIntKey(b[0]));
    if (p === "" || !(n || q.start || q.end) || !(fx || q.by === "key" || !q.by && !q.start && !q.end) || !plain(q.start) || !plain(q.end) || this.ancestorRow(p)) return all();
    if (fx) { const v = this.effects(p, q); return v === undefined ? all() : v }
    // number-like keys sort before all others, which is not the row order: leave those to queryValue
    for (const d of ["", "-"]) if (this.x("SELECT 1 FROM t WHERE p>=? AND p<? LIMIT 1", p + "/" + d + "0", p + "/" + d + ":").length) return all();
    const from = p + "/" + (q.start?.[0] ?? ""), to = p + "/" + (q.end?.[0] ?? "\uffff"), dir = q.limit?.last ? "DESC" : "ASC";
    const v = this.kids(p, this.x(`SELECT p,v FROM t WHERE p>=? AND p<=? ORDER BY p ${dir} LIMIT ?`, from, to, n || -1));
    return v === undefined ? all() : v;
  }
  effects(p, q) { // ordered by "at"; undefined when the index cannot be made
    if (!this.fxIndex) try { // made once per group: it lists each effect, about one row written per effect
      this.x(`CREATE INDEX t_fx ON t(${ROOMOF}, ${AT}) WHERE ${ISFX}`); this.fxIndex = true;
    } catch (e) { return }
    const dir = q.limit?.last ? "DESC" : "ASC", b = [p.slice(0, -"combatImpacts".length)];
    let where = `${ISFX} AND ${ROOMOF}=?`;
    if (q.start) { where += ` AND ${AT}>=?`; b.push(q.start[0]) }
    if (q.end) { where += ` AND ${AT}<=?`; b.push(q.end[0]) }
    return this.kids(p, this.x(`SELECT p,v FROM t INDEXED BY t_fx WHERE ${where} ORDER BY ${AT} ${dir}, p ${dir} LIMIT ?`, ...b, q.limit?.n || -1));
  }
  kids(p, rows) { // rows of p's children -> { key: value }; undefined when they cannot be told from rows
    const out = {};
    for (const r of rows) {
      const k = r.p.slice(p.length + 1);
      if (k.includes("/")) return; // a child big enough to be cut into rows of its own
      out[k] = JSON.parse(r.v);
    }
    return rows.length ? out : null;
  }
  shallow(p) { // like Firebase: every child key maps to true. Rows are listed, never parsed: get() of img runs out of memory
    p = split(p).join("/");
    const a = this.ancestorRow(p);
    let out = null;
    if (a) {
      const v = getIn(a.v, a.rel);
      if (!v || typeof v !== "object") return v;
      for (const k in v) (out ??= {})[k] = true;
      return out;
    }
    const base = split(p).length; // only keys are read: img children are big data-URL strings
    const rows = p === "" ? this.x("SELECT p FROM t") : this.x("SELECT p FROM t WHERE p>? AND p<?", p + "/", p + "0");
    for (const r of rows) (out ??= {})[split(r.p)[base]] = true;
    return out;
  }
  dropBelow(p) {
    if (p === "") this.x("DELETE FROM t");
    else this.x("DELETE FROM t WHERE p>? AND p<?", p + "/", p + "0");
  }
  store(p, v) { // v is normalized; replaces row p (descendants already gone)
    if (v === null) return void this.x("DELETE FROM t WHERE p=?", p);
    const s = JSON.stringify(v);
    if (s.length > ROW_MAX && typeof v === "object") {
      this.x("DELETE FROM t WHERE p=?", p);
      for (const k in v) this.store(p ? p + "/" + k : k, v[k]);
    } else this.x("INSERT INTO t(p,v) VALUES(?,?) ON CONFLICT(p) DO UPDATE SET v=excluded.v", p, s);
  }
  write(p, v) {
    p = split(p).join("/");
    v = norm(v);
    const a = this.ancestorRow(p);
    if (a && a.p !== p) { // inside an existing row: rewrite that row
      if (v === null && getIn(a.v, a.rel) === null) return;
      this.store(a.p, norm(setIn(a.v, a.rel, v)));
    } else {
      this.dropBelow(p);
      this.store(p, v);
    }
  }

  // ---- sockets ----
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/api/ws")) {
      if (req.headers.get("Upgrade") !== "websocket") return new Response("expected websocket", { status: 426 });
      const [client, server] = Object.values(new WebSocketPair());
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({ od: [] });
      this.subs.set(server, new Set());
      server.send(JSON.stringify({ t: "hi", now: Date.now(), use: this.usage() }));
      return new Response(null, { status: 101, webSocket: client });
    }
    if (url.pathname.startsWith("/api/rest/")) { // GET only; the play tool's media scan uses ?shallow=true
      const path = decodeURIComponent(url.pathname.split("/").slice(4).join("/").replace(/\.json$/, ""));
      const v = url.searchParams.get("shallow") === "true" ? this.shallow(path) : this.get(path);
      return Response.json(v, { headers: { "Cache-Control": "no-store" } });
    }
    return new Response("not found", { status: 404 });
  }

  broadcast(from, ops) {
    const msg = JSON.stringify({ t: "w", ops });
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === from) continue;
      const s = this.subs.get(ws); // unknown socket (after wake, before it resubscribed): send everything
      if (!s || ops.some(([p]) => [...s].some(q => overlaps(p, q)))) try { ws.send(msg) } catch (e) { }
    }
  }
  apply(from, ops) { // ops: [[path, value]], applied atomically, then sent to other subscribers
    const out = ops.map(([p, v]) => [split(p).join("/"), norm(v)]);
    this.ctx.storage.transactionSync(() => { for (const [p, v] of out) this.write(p, v) });
    this.broadcast(from, out);
  }

  webSocketMessage(ws, raw) {
    let m;
    try { m = JSON.parse(raw) } catch (e) { return }
    const ack = x => ws.send(JSON.stringify({ t: "ack", id: m.id, ...x }));
    try {
      const s = this.subs.get(ws); // none after a wake until the page's "subs" arrives; until then it gets every write
      switch (m.op) {
        case "subs": this.subs.set(ws, new Set(m.ps)); break;
        case "sub": // w: only the last w children are wanted (limitToLast), by key or by the child named o
          s?.add(m.p);
          ws.send(JSON.stringify({ t: "d", p: m.p, w: m.w, o: m.o, v: this.query(m.p, m.w && { ...(m.o && { by: "child", child: m.o }), limit: { n: m.w, last: true } }) }));
          break;
        case "unsub": s?.delete(m.p); break;
        case "get": ack({ v: this.query(m.p, m.q) }); break;
        case "set": this.apply(ws, [[m.p, m.v]]); ack({}); break;
        case "upd": this.apply(ws, Object.entries(m.v || {}).map(([k, v]) => [m.p + "/" + k, v])); ack({}); break;
        case "cas": { // transaction step: write only if the value is still what the client computed from
          const cur = this.get(m.p);
          if (canon(cur) !== canon(norm(m.e))) ack({ ok: false, v: cur });
          else { this.apply(ws, [[m.p, m.v]]); ack({ ok: true }) }
          break;
        }
        case "casm": { // the same over several paths below p, all or nothing: e and v map each path to its old and new value
          const cur = {}; let same = true;
          for (const k in m.e) if (canon(cur[k] = this.get(m.p + "/" + k)) !== canon(norm(m.e[k]))) same = false;
          if (!same) ack({ ok: false, v: cur });
          else { this.apply(ws, Object.entries(m.v || {}).map(([k, v]) => [m.p + "/" + k, v])); ack({ ok: true }) }
          break;
        }
        case "od": case "odc": { // onDisconnect: kept on the socket so it survives hibernation
          const a = ws.deserializeAttachment() || { od: [] };
          a.od = a.od.filter(x => x[0] !== m.p);
          if (m.op === "od") a.od.push([m.p, m.v ?? null]);
          if (JSON.stringify(a).length > 1800) throw Error("onDisconnect value too large");
          ws.serializeAttachment(a); ack({}); break;
        }
        default: ack({ err: "unknown op" });
      }
    } catch (e) { if (m.id) ack({ err: String(e.message || e) }) }
  }
  closed(ws) {
    const od = ws.deserializeAttachment()?.od || [];
    this.subs.delete(ws);
    if (od.length) this.apply(ws, od);
  }
  webSocketClose(ws) { this.closed(ws) }
  webSocketError(ws) { this.closed(ws) }
}
