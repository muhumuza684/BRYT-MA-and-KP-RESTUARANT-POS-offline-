// Run: node test-sync.js   Two computers sell separately, then swap journals.
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), { apply } = require('../sync');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sync-')), K = 'sahani.o.x', L = ['orders', 'exp', 'prints', 'closes'];
function till(name) {
  delete require.cache[require.resolve('../db')]; const db = require('../db'); db.init(path.join(dir, name + '.db'), path.join(dir, name));
  const st = { orders: [], exp: [], prints: [], closes: [], open: [] };
  const save = () => db.patch(K, { meta: JSON.stringify({ open: st.open }), ch: Object.fromEntries(L.map(l => [l, { len: st[l].length, set: st[l].map((x, i) => [i, JSON.stringify(x)]) }])) });
  return { db, st, save };
}
const A = till('a'), B = till('b');
A.st.orders.push({ code: 'AAA', t: 1, tot: 3000, st: 'PAID' }); A.st.open.push({ id: 'bill1', tb: 'T3' }); A.save();
B.st.orders.push({ code: 'BBB', t: 2, tot: 5000, st: 'PAID' }); B.st.exp.push({ id: 'e1', tot: 500, st: 'OK' }); B.save();
A.st.orders[0].st = 'VOID'; A.st.open = []; A.save();
const ja = A.db.ops(), jb = B.db.ops(), view = ops => ops.reduce(apply, {});
const one = view([...ja, ...jb]), two = view([...jb, ...ja, ...ja]);
const norm = s => JSON.stringify([s.orders.map(o => o.code + o.st).sort(), s.exp.map(e => e.id), s.open.map(b => b.id)]);
assert.strictEqual(norm(one), norm(two));
assert.strictEqual(norm(one), JSON.stringify([['AAAVOID', 'BBBPAID'], ['e1'], []]));
assert.strictEqual(view([...ja.slice().reverse()]).orders[0].st, 'VOID', 'an older copy must not undo a void');
console.log(`PASS: ${ja.length + jb.length} journal entries, both computers agree, nothing doubled`);
A.db.close(); B.db.close();
