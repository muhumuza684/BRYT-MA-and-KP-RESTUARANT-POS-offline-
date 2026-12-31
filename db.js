// Records live in one SQLite file. Each sale/spending entry is its own row, so a save writes only what changed.
const fs = require('fs'), path = require('path'), Database = require('better-sqlite3');
const LISTS = ['orders', 'exp', 'prints', 'closes'];
const isOrg = k => k === 'sahani.v7' || k.startsWith('sahani.o.');
const stable = v => JSON.stringify(v, (_k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(n => [n, x[n]])) : x);
let db, file, snaps, cache = new Map();

function open(f) {
  const d = new Database(f);
  try {
    if (d.pragma('quick_check', { simple: true }) !== 'ok') throw new Error('damaged');
    d.pragma('journal_mode = WAL'); d.pragma('synchronous = FULL');   // survives power cuts
    d.exec('CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, v TEXT); CREATE TABLE IF NOT EXISTS rows(k TEXT, list TEXT, i INTEGER, v TEXT, PRIMARY KEY(k,list,i))');
    d.exec('CREATE TABLE IF NOT EXISTS ops(id TEXT PRIMARY KEY, dev TEXT, k TEXT, t INTEGER, type TEXT, data TEXT); CREATE TABLE IF NOT EXISTS me(dev TEXT); CREATE INDEX IF NOT EXISTS opdata ON ops(type, data); CREATE TABLE IF NOT EXISTS cur(name TEXT PRIMARY KEY, n INTEGER)');
    if (!d.prepare('SELECT dev FROM me').get()) d.prepare('INSERT INTO me VALUES(?)').run(require('crypto').randomUUID());
    return d;
  } catch (e) { d.close(); throw e; }
}
const snapshots = () => fs.existsSync(snaps) ? fs.readdirSync(snaps).filter(f => /^pos-.*\.db$/.test(f)).sort() : [];

// Returns a message for the user if a damaged file had to be repaired.
exports.init = (f, snapDir) => {
  file = f; snaps = snapDir; cache = new Map();
  try { db = open(f); return ''; }
  catch (e) {
    if (!/damaged|malformed|not a database/i.test(e.message + e.code)) throw e;
    const tag = Date.now();
    for (const s of ['', '-wal', '-shm']) if (fs.existsSync(f + s)) fs.renameSync(f + s, `${f}.damaged-${tag}${s}`);
    for (const n of snapshots().reverse()) {
      try { fs.copyFileSync(path.join(snaps, n), f); db = open(f); return `The records file was damaged. It was restored from the copy of ${n.slice(4, -3)}. Check the latest sales.`; }
      catch { fs.rmSync(f, { force: true }); }
    }
    db = open(f); return 'The records file was damaged and no database copy was found. Restore a backup when asked.';
  }
};
exports.get = k => {
  const r = db.prepare('SELECT v FROM kv WHERE k=?').get(k);
  if (!r) return null;
  if (!isOrg(k)) return r.v;
  const o = JSON.parse(r.v), q = db.prepare('SELECT v FROM rows WHERE k=? AND list=? ORDER BY i').pluck();
  for (const l of LISTS) { const a = q.all(k, l); cache.set(k + l, a); o[l] = a.map(x => JSON.parse(x)); }
  return JSON.stringify(o);
};
// Like get, but only records newer than `since`; _off says how many older ones stay on disk.
exports.recent = (k, since) => {
  const r = db.prepare('SELECT v FROM kv WHERE k=?').get(k);
  if (!r || !isOrg(k)) return r ? r.v : null;
  const o = JSON.parse(r.v); o._off = {};
  for (const l of LISTS) {
    const got = []; let cut = 0;
    for (const x of db.prepare('SELECT i,v FROM rows WHERE k=? AND list=? ORDER BY i DESC').iterate(k, l)) {
      if (JSON.parse(x.v).t < since) { cut = x.i + 1; break; }
      got.push(x.v);
    }
    got.reverse();
    const a = new Array(cut); for (const v of got) a.push(v);
    cache.set(k + l, a); o._off[l] = cut; o[l] = got.map(v => JSON.parse(v));
  }
  return JSON.stringify(o);
};
exports.older = (k, off) => Object.fromEntries(LISTS.map(l => {
  const a = db.prepare('SELECT v FROM rows WHERE k=? AND list=? AND i<? ORDER BY i').pluck().all(k, l, off[l] || 0), c = cache.get(k + l);
  if (c) a.forEach((v, i) => { c[i] = v; });
  return [l, a.map(v => JSON.parse(v))];
}));
exports.hasSetup = () => db.prepare('SELECT v FROM kv').pluck().all().some(v => v.includes('"setup":true'));
function put(k, v, fresh) {
  let meta = v;
  if (isOrg(k)) {
    const o = JSON.parse(v);
    const up = db.prepare('INSERT OR REPLACE INTO rows VALUES(?,?,?,?)'), cut = db.prepare('DELETE FROM rows WHERE k=? AND list=? AND i>=?');
    for (const l of LISTS) {
      const next = (o[l] || []).map(x => JSON.stringify(x)), old = cache.get(k + l);
      next.forEach((x, i) => { if (!old || old[i] !== x) up.run(k, l, i, x); });
      if (!old || old.length > next.length) cut.run(k, l, next.length);
      fresh.push([k + l, next]); delete o[l];
    }
    meta = JSON.stringify(o);
  }
  db.prepare('INSERT OR REPLACE INTO kv VALUES(?,?)').run(k, meta);
}
function write(fn) {   // all or nothing
  const fresh = [];
  db.transaction(() => fn(fresh))();
  for (const [k, a] of fresh) cache.set(k, a);
}
exports.set = (k, v) => write(f => put(k, v, f));
// The sync journal: one entry per new or changed record, written in the same transaction as the record.
function journal(k, meta, ch) {
  const dev = db.prepare('SELECT dev FROM me').pluck().get(), ins = db.prepare('INSERT INTO ops VALUES(?,?,?,?,?,?)');
  const seenOp = db.prepare('SELECT 1 FROM ops WHERE type=? AND data=?');   // don't echo what came from another computer
  const log = (type, data) => seenOp.get(type, data) || ins.run(require('crypto').randomUUID(), dev, k, Date.now(), type, data);
  for (const l of LISTS) { const old = new Set(cache.get(k + l) || []); for (const [, x] of ch[l].set) if (!old.has(x)) log(l, x); }
  const prev = db.prepare('SELECT v FROM kv WHERE k=?').pluck().get(k);
  const a = (prev && JSON.parse(prev).open) || [], b = JSON.parse(meta).open || [];
  for (const x of b) if (!a.some(y => y.id === x.id)) log('holdPut', JSON.stringify(x));
  for (const x of a) if (!b.some(y => y.id === x.id)) log('holdDel', JSON.stringify({ id: x.id }));
}
// Journal exchange. Entries keep their id, so receiving one twice changes nothing.
exports.device = () => db.prepare('SELECT dev FROM me').pluck().get();
exports.opsAfter = (n, dev, mine) => db.prepare(`SELECT rowid AS n,id,dev,k,t,type,data FROM ops WHERE rowid>? AND dev ${mine ? '=' : '<>'} ? ORDER BY rowid LIMIT 500`).all(n, dev);
exports.receive = ops => write(() => { const ins = db.prepare('INSERT OR IGNORE INTO ops VALUES(?,?,?,?,?,?)'); for (const o of ops) ins.run(o.id, o.dev, o.k, o.t, o.type, o.data); });
exports.cursor = (name, n) => { if (n !== undefined) db.prepare('INSERT OR REPLACE INTO cur VALUES(?,?)').run(name, n); return db.prepare('SELECT n FROM cur WHERE name=?').pluck().get(name) || 0; };
// What the main computer shares: menu, staff and business settings, not its own order or counter.
exports.shared = k => { const v = db.prepare('SELECT v FROM kv WHERE k=?').pluck().get(k); if (!v) return null; const data = JSON.parse(v); for (const f of ['seq', 'cart', 'open', 'gone', 'seen', 'np', 'float']) delete data[f]; return { k, data }; };
// Put every existing record in the journal, so a computer that joins later gets the history too.
function fill(k) {
  const dev = exports.device(), has = db.prepare('SELECT 1 FROM ops WHERE type=? AND data=?'), ins = db.prepare('INSERT INTO ops VALUES(?,?,?,?,?,?)');
  const log = (type, data) => has.get(type, data) || ins.run(require('crypto').randomUUID(), dev, k, Date.now(), type, data);
  for (const l of LISTS) for (const v of db.prepare('SELECT v FROM rows WHERE k=? AND list=? ORDER BY i').pluck().all(k, l)) log(l, v);
  const m = db.prepare('SELECT v FROM kv WHERE k=?').pluck().get(k);
  for (const b of (m && JSON.parse(m).open) || []) log('holdPut', JSON.stringify(b));
}
exports.backfill = k => write(() => fill(k));
// After a restore or "delete all sales": tell the others to clear, then send what remains.
exports.reset = k => write(() => {
  const id = require('crypto').randomUUID();
  db.prepare('INSERT INTO ops VALUES(?,?,?,?,?,?)').run(id, exports.device(), k, Date.now(), 'reset', '{}');
  db.prepare('DELETE FROM ops WHERE k=? AND id<>?').run(k, id);
  fill(k);
});
exports.ops = () => db.prepare('SELECT id,dev,k,t,type,data FROM ops ORDER BY rowid').all().map(o => ({ ...o, data: JSON.parse(o.data) }));
// Save just the changed records of one business, all or nothing.
exports.patch = (k, { meta, ch }) => write(fresh => {
  journal(k, meta, ch);
  const up = db.prepare('INSERT OR REPLACE INTO rows VALUES(?,?,?,?)'), cut = db.prepare('DELETE FROM rows WHERE k=? AND list=? AND i>=?');
  for (const l of LISTS) {
    const a = (cache.get(k + l) || []).slice(0, ch[l].len);
    for (const [i, x] of ch[l].set) { up.run(k, l, i, x); a[i] = x; }
    cut.run(k, l, ch[l].len); fresh.push([k + l, a]);
  }
  db.prepare('INSERT OR REPLACE INTO kv VALUES(?,?)').run(k, meta);
});
// Hand out the full export in small pieces, in the same shape as all().
exports.stream = out => {
  let first = true; out('{');
  for (const { k, v } of db.prepare('SELECT k,v FROM kv').all()) {
    out((first ? '' : ',') + JSON.stringify(k) + ':'); first = false;
    if (!isOrg(k)) { out(JSON.stringify(v)); continue; }
    const esc = s => JSON.stringify(s).slice(1, -1);
    out('"' + esc(v.slice(0, -1)));
    let comma = v.length > 2;
    for (const l of LISTS) {
      out(esc((comma ? ',' : '') + JSON.stringify(l) + ':[')); comma = true;
      let i = 0;
      for (const r of db.prepare('SELECT v FROM rows WHERE k=? AND list=? ORDER BY i').iterate(k, l)) out(esc((i++ ? ',' : '') + r.v));
      out(']');
    }
    out('}"');
  }
  out('}');
};
exports.remove = k => { write(() => { db.prepare('DELETE FROM kv WHERE k=?').run(k); db.prepare('DELETE FROM rows WHERE k=?').run(k); }); for (const l of LISTS) cache.delete(k + l); };
exports.all = () => Object.fromEntries(db.prepare('SELECT k FROM kv').pluck().all().map(k => [k, exports.get(k)]));
// Copy old records in, then read them back and compare. Any difference cancels the whole copy.
exports.importAll = data => write(fresh => {
  for (const [k, v] of Object.entries(data)) {
    put(k, v, fresh);
    const want = isOrg(k) ? JSON.parse(v) : v;
    if (isOrg(k)) for (const l of LISTS) want[l] = want[l] || [];
    const got = exports.get(k);
    if (stable(isOrg(k) ? JSON.parse(got) : got) !== stable(want)) throw new Error('Copy check failed for ' + k);
  }
});
// One database copy per day, last 14 days. A copy is checked before it replaces the previous one.
exports.snapshot = async () => {
  fs.mkdirSync(snaps, { recursive: true });
  const to = path.join(snaps, `pos-${new Date().toISOString().slice(0, 10)}.db`), tmp = to + '.tmp';
  await db.backup(tmp);
  const c = new Database(tmp); const ok = c.pragma('quick_check', { simple: true }) === 'ok'; c.pragma('journal_mode = DELETE'); c.close();
  if (!ok) return false;
  fs.renameSync(tmp, to);
  const a = snapshots(); while (a.length > 7) fs.unlinkSync(path.join(snaps, a.shift()));
  return true;
};
exports.close = () => db && db.close();
