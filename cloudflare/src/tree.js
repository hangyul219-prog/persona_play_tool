// JSON-tree helpers shared by the server (src/worker.js) and the browser shim (public/fbshim.js),
// following Firebase Realtime Database rules: arrays are stored as objects, null/empty nodes vanish.
export const split = p => String(p ?? "").split("/").filter(Boolean);

export function norm(v) {
  if (v === undefined || v === null) return null;
  if (typeof v !== "object") return typeof v === "number" && !isFinite(v) ? null : v;
  const out = {};
  let any = false;
  for (const k in v) { const c = norm(v[k]); if (c !== null) { out[k] = c; any = true } }
  return any ? out : null;
}

export function canon(v) { // stable JSON: same data, same string
  if (v === null || typeof v !== "object") return JSON.stringify(v ?? null);
  return "{" + Object.keys(v).sort().map(k => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}";
}

export function getIn(v, parts) {
  for (const k of parts) { if (v === null || typeof v !== "object" || !(k in v)) return null; v = v[k] }
  return v ?? null;
}

// returns the new root; copies only along the path
export function setIn(root, parts, v) {
  if (!parts.length) return v;
  const base = root !== null && typeof root === "object" ? { ...root } : {};
  const [k, ...rest] = parts;
  const child = setIn(base[k] ?? null, rest, v);
  if (child === null || child === undefined) delete base[k]; else base[k] = child;
  return base;
}

export const overlaps = (a, b) => a === b || a === "" || b === "" || a.startsWith(b + "/") || b.startsWith(a + "/");

// Firebase query order and filters (orderByChild/Key/Value, startAt/endAt/equalTo, limitToFirst/Last);
// the browser copy is in public/fbshim.js, and tests/shim.test.mjs checks both give the same answer.
const INT = /^-?(0|[1-9]\d{0,9})$/;
export const isIntKey = k => INT.test(k) && +k >= -2147483648 && +k <= 2147483647;
export function keyCmp(a, b) {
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
function sortVal(q, k, v) { return q.by === "key" ? k : q.by === "value" ? v : q.by === "child" ? getIn(v, split(q.child)) : null }
function cmpEntry(q, a, b) { return q.by === "key" ? keyCmp(a[0], b[0]) : valCmp(a[1], b[1]) || keyCmp(a[0], b[0]) }
function inBound(q, k, sv, bound, dir) {
  if (!bound) return true;
  let c = q.by === "key" ? keyCmp(k, String(bound[0])) : valCmp(sv, bound[0]);
  if (c === 0 && q.by !== "key" && bound[1] != null) c = keyCmp(k, String(bound[1]));
  return dir > 0 ? c >= 0 : c <= 0;
}
export function entries(q, data) {
  if (data === null || typeof data !== "object") return [];
  let list = Object.keys(data).map(k => [k, sortVal(q, k, data[k]), data[k]]);
  list.sort((a, b) => cmpEntry(q, a, b));
  if (q.start || q.end) list = list.filter(([k, sv]) => inBound(q, k, sv, q.start, 1) && inBound(q, k, sv, q.end, -1));
  if (q.limit) list = q.limit.last ? list.slice(Math.max(0, list.length - q.limit.n)) : list.slice(0, q.limit.n);
  return list.map(([k, , v]) => [k, v]);
}
export const queryValue = (q, data) => { const l = entries(q, data); return l.length ? Object.fromEntries(l) : null };
