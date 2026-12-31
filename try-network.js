// Tries the connection between two real computers, using throw-away records (never your live data).
//   Main computer:   node try-network.js main
//   Other computer:  node try-network.js join <main computer IP> <pairing code>
const os = require('os'), path = require('path'), fs = require('fs'), db = require('./db'), net = require('./net');
const [mode, host, code] = process.argv.slice(2), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'try-'));
if (mode !== 'main' && !(mode === 'join' && host && code)) { console.log('Use: main   or   join <IP> <code>'); process.exit(1); }
db.init(path.join(dir, 'try.db'), dir);
const sale = JSON.stringify({ code: mode, t: Date.now() });
db.patch('sahani.o.try', { meta: '{}', ch: Object.fromEntries(['orders', 'exp', 'prints', 'closes'].map(l => [l, l === 'orders' ? { len: 1, set: [[0, sale]] } : { len: 0, set: [] }])) });
if (mode === 'main') {
  const c = net.newCode(); net.serve(db, c);
  console.log('Pairing code:', c);
  for (const a of Object.values(os.networkInterfaces()).flat()) if (a.family === 'IPv4' && !a.internal) console.log('This computer:', a.address);
  console.log('Leave this window open.');
} else net.sync(db, host, code).then(r => console.log(`Connected. Sent ${r.sent}, received ${r.got}.`)).catch(e => console.log('Failed:', e.message));
