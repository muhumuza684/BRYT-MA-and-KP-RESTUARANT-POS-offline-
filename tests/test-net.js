// Run: node test-net.js   A main computer and another one, talking over this machine's network.
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), net = require('../net'), { apply } = require('../sync');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'net-')), L = ['orders', 'exp', 'prints', 'closes'];
function till(name) {
  delete require.cache[require.resolve('../db')]; const db = require('../db'); db.init(path.join(dir, name + '.db'), path.join(dir, name));
  const orders = [];
  db.sell = code => { orders.push(JSON.stringify({ code, t: orders.length })); db.patch('sahani.o.x', { meta: '{}', ch: Object.fromEntries(L.map(l => [l, l === 'orders' ? { len: orders.length, set: [[orders.length - 1, orders.at(-1)]] } : { len: 0, set: [] }])) }); };
  return db;
}
const sales = db => db.ops().reduce(apply, {}).orders.map(o => o.code).sort().join();
(async () => {
  const main = till('main'), other = till('other'), code = net.newCode(), PORT = 47999;
  main.sell('M1'); other.sell('O1');
  await assert.rejects(net.sync(other, '127.0.0.1', code, PORT));            // main is off: nothing is lost
  other.sell('O2');
  let server = net.serve(main, code, PORT);
  await assert.rejects(net.sync(other, '127.0.0.1', net.newCode(), PORT), /pairing/);
  assert.deepStrictEqual(await net.sync(other, '127.0.0.1', code, PORT), { sent: 2, got: 1 });
  assert.deepStrictEqual(await net.sync(other, '127.0.0.1', code, PORT), { sent: 0, got: 0 });
  other.cursor('sent', 0); await net.sync(other, '127.0.0.1', code, PORT);    // resend everything: no duplicates
  assert.strictEqual(sales(main), 'M1,O1,O2'); assert.strictEqual(sales(other), 'M1,O1,O2'); assert.strictEqual(main.ops().length, 3);
  for (let i = 0; i < 1200; i++) main.sell('B' + i);                           // a large backlog
  assert.strictEqual((await net.sync(other, '127.0.0.1', code, PORT)).got, 1200);
  console.log('PASS: offline then reconnect, wrong code refused, no duplicates, 1200-entry backlog');
  server.close(); main.close(); other.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
