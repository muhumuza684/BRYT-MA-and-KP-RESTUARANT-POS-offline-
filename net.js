// Computers talk over the local network. Every message is encrypted with a key made from the pairing code,
// so a computer without the code can neither read the traffic nor be accepted.
const http = require('http'), crypto = require('crypto');
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 12 }, (_, i) => (i && i % 4 === 0 ? '-' : '') + ABC[crypto.randomInt(ABC.length)]).join('');
const keyOf = code => crypto.scryptSync(code.replace(/[^A-Z0-9]/gi, '').toUpperCase(), 'bryt-kp-sync', 32);
function seal(key, obj) { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv), body = Buffer.concat([c.update(JSON.stringify(obj)), c.final()]); return Buffer.concat([iv, c.getAuthTag(), body]); }
function unseal(key, buf) { const d = crypto.createDecipheriv('aes-256-gcm', key, buf.subarray(0, 12)); d.setAuthTag(buf.subarray(12, 28)); return JSON.parse(Buffer.concat([d.update(buf.subarray(28)), d.final()])); }

// Main computer.
function serve(db, code, port = 47615, k) {
  const key = keyOf(code);
  return http.createServer((req, res) => {
    const parts = []; let size = 0;
    req.on('data', d => { size += d.length; if (size > 8e6) req.destroy(); else parts.push(d); });
    req.on('end', () => {
      let m;
      try { if (req.method !== 'POST' || req.url !== '/sync') throw 0; m = unseal(key, Buffer.concat(parts)); }
      catch { res.writeHead(403); return res.end(); }
      try { db.receive(m.ops); res.end(seal(key, { ops: db.opsAfter(m.since, m.dev, false), shared: k ? db.shared(k) : null })); }
      catch { res.writeHead(500); res.end(); }
    });
  }).listen(port);
}
const post = (host, port, body) => new Promise((ok, no) => {
  const r = http.request({ host, port, path: '/sync', method: 'POST', timeout: 5000 }, res => {
    const p = []; res.on('data', d => p.push(d));
    res.on('end', () => res.statusCode === 200 ? ok(Buffer.concat(p)) : no(new Error(res.statusCode === 403 ? 'Wrong pairing code' : 'Main computer error')));
  });
  r.on('timeout', () => r.destroy(new Error('Main computer not reachable'))); r.on('error', no); r.end(body);
});
// Other computer: send what is new here, fetch what is new there. Safe to repeat after a lost connection.
async function sync(db, host, code, port = 47615) {
  const key = keyOf(code), dev = db.device(); let sent = 0, got = 0;
  for (;;) {
    const out = db.opsAfter(db.cursor('sent'), dev, true), since = db.cursor('got');
    const { ops, shared } = unseal(key, await post(host, port, seal(key, { dev, since, ops: out })));
    db.receive(ops);
    if (out.length) db.cursor('sent', out[out.length - 1].n);
    if (ops.length) db.cursor('got', ops[ops.length - 1].n);
    sent += out.length; got += ops.length;
    if (out.length < 500 && ops.length < 500) return shared ? { sent, got, shared } : { sent, got };
  }
}
module.exports = { newCode, serve, sync };
