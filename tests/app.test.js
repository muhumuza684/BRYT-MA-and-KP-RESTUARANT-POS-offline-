const test = require('node:test'), assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib');
const { _electron } = require('playwright-core');
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pos-test-'));
const SYNC = fs.existsSync(path.join(__dirname, '..', 'net.js'));

async function start(dir) {
  const args = [path.join(__dirname, 'app-under-test.js')]; if (process.platform === 'linux') args.unshift('--no-sandbox');
  const app = await _electron.launch({ executablePath: require('electron'), args, env: { ...process.env, POS_TEST_DIR: dir } });
  const p = await app.firstWindow(), errors = [];
  p.on('pageerror', e => errors.push(e.message)); p.on('dialog', d => d.accept().catch(() => {}));
  await p.waitForFunction(() => typeof render === 'function' && document.querySelector('#app').children.length);
  const ev = s => p.evaluate(s), wait = ms => p.waitForTimeout(ms);
  await ev(`window.said=[];const t0=toast;toast=m=>{said.push(m);t0(m)}`);
  const clear = () => ev(`document.querySelectorAll('div[style*="z-index: 60"]').forEach(e=>e.remove());M=null;mr()`);
  return {
    app, p, ev, wait, errors, clear,
    jobs: async () => { await wait(1200); return app.evaluate(() => global.jobs.splice(0)); },
    said: () => ev(`said.splice(0).join(' | ')`),
    async setup(menu = 'Rolex, 3000\nSoda, 2000, Drinks') {
      await ev(`pickW('mode','General')`); await p.fill('#w_n', 'Test Restaurant'); await ev(`wn()`);
      await p.fill('#w_o', 'Owner'); await p.fill('#w_pin', 'own123'); await p.fill('#w_pin2', 'own123'); await p.fill('#w_ph', '0759000001'); await ev(`wn()`);
      await p.fill('#w_menu', menu); await ev(`wn()`);
      await p.fill('#w_sn', 'Joe'); await p.selectOption('#w_sr', 'cashier'); await p.fill('#w_sp', 'joe123'); await p.fill('#w_sph', '0759000002'); await ev(`wadd();wfin()`);
      await wait(500); await clear();
    },
    async login(i, password) {
      await clear(); await ev(`if(pick)openOrg(CUR);if(me)logout();rec=false;recRes=null;err='';sel=${i};render()`);
      await p.fill('#pw', password); await p.press('#pw', 'Enter'); await wait(300); await clear();
    },
    async sell(i = 0) { await ev(`view='sell';render();add(S.items[${i}].id);openPay();goReview();confirmPay()`); await wait(1500); await clear(); },
    async close() { await app.close(); assert.deepStrictEqual(errors, [], 'the app reported errors'); },
  };
}
const with1 = fn => async () => { const dir = temp(), a = await start(dir); try { await a.setup(); await fn(a, dir); } finally { await a.close(); } };

test('setup refuses bad menu lines and duplicate phone numbers', async () => {
  const a = await start(temp());
  await a.setup('Rolex, 3000\nRolex, 3500\nNo price\nJuice, 2500.50');
  assert.strictEqual(await a.ev(`S.items.map(i=>i.n).join()`), 'Rolex');
  assert.strictEqual(await a.ev(`taken('+256759000001',S.users)`), true);
  await a.close();
});
test('a cash sale prints a receipt and keeps the money right', with1(async a => {
  await a.sell(0);
  assert.strictEqual(await a.ev(`S.orders[0].tot`), 3000);
  assert.match((await a.jobs()).map(j => j.text).join(), /Rolex/);
}));
test('held bills, sold-out items and removing what was ordered', with1(async a => {
  await a.ev(`view='sell';render();add(S.items[0].id);S.cart.tb='T3';holdBill()`);
  assert.strictEqual(await a.ev(`S.open.length`), 1);
  await a.ev(`add(S.items[1].id);S.items[1].off=true;openPay()`); assert.match(await a.said(), /sold out/);
  await a.ev(`S.cart.l=[]`); await a.login(1, 'joe123');
  await a.ev(`view='sell';render();openBill(S.open[0].id);cq(0,-1)`);
  assert.match(await a.said(), /Already ordered/);
}));
test('end of day counts float and drawer spending, and closes once', with1(async a => {
  await a.sell(0);
  await a.ev(`view='spend';render()`); await a.p.fill('#si', 'Salt'); await a.p.fill('#sp', '500'); await a.ev(`spAdd();spSave()`);
  await a.ev(`M={t:'close'};mr()`); await a.p.fill('#fl', '10000'); await a.ev(`closeDay()`); await a.wait(1500);
  assert.strictEqual(await a.ev(`S.closes[0].exp`), 12500);
  await a.ev(`M={t:'close'};mr();`); assert.strictEqual(await a.ev(`canClose(S.closes[0].d)`), false);
}));
test('passwords are scrambled on disk, lock after 5 tries, and recovery still works', with1(async a => {
  assert.ok(!(await a.ev(`brytmaDB.getItem(okey(CUR))`)).includes('own123'));
  for (let i = 0; i < 5; i++) await a.login(1, 'wrong' + i);
  await a.login(1, 'joe123'); assert.strictEqual(await a.ev(`me===null`), true);
  await a.ev(`rec=true;sel=null;render()`); await a.p.fill('#rph', '0759000002'); await a.ev(`recover()`);
  assert.match(await a.p.innerText('#app'), /joe123/);
}));
test('an automatic backup restores, and data survives a restart', async () => {
  const dir = temp(); let a = await start(dir); await a.setup(); await a.sell(0);
  await a.ev(`brytmaApp.backupNow()`); await a.wait(1000);
  const folder = path.join(dir, 'docs', 'Bryt Ma & KP POS', 'Backups'), file = path.join(folder, fs.readdirSync(folder).find(f => f.endsWith('.gz')));
  assert.ok(zlib.gunzipSync(fs.readFileSync(file)).includes('Rolex'));
  await a.ev(`S.orders=[];save();view='set';ST='data';render()`); await a.p.setInputFiles('input[type=file]', file); await a.wait(1000);
  assert.strictEqual(await a.ev(`S.orders.length`), 1);
  await a.close(); a = await start(dir); await a.login(0, 'own123');
  assert.strictEqual(await a.ev(`S.orders.length`), 1); await a.close();
});
test('kitchen and bar each get only their own items', with1(async a => {
  await a.ev(`addSections(3);S.biz.route={Drinks:S.biz.stations[1].id};save()`);
  await a.ev(`view='sell';render();add(S.items[0].id);add(S.items[1].id);openPay();goReview();confirmPay()`);
  const text = (await a.jobs()).map(j => j.text), kitchen = text.find(t => t.includes('KITCHEN')), bar = text.find(t => t.includes('BAR'));
  assert.match(kitchen, /Rolex/); assert.doesNotMatch(kitchen, /Soda/); assert.match(bar, /Soda/); assert.doesNotMatch(bar, /Rolex/);
}));
test('two computers sync sales, protect held bills and follow a delete', { skip: !SYNC }, async () => {
  const main = await start(temp()), other = await start(temp());
  try {
    await main.setup(); await main.sell(0); await main.ev(`mainOn()`); await main.wait(1000);
    const code = await main.ev(`SY.code`); await main.clear();
    await other.ev(`syncDlg()`); await other.wait(300); await other.p.fill('#jh', '127.0.0.1'); await other.p.fill('#jc', code);
    await other.ev(`joinMain()`); await other.wait(4000); await other.ev(`window.said=[];const t0=toast;toast=m=>{said.push(m);t0(m)}`);
    await other.login(0, 'own123'); await other.sell(0); await main.wait(9000);
    for (const c of [main, other]) assert.strictEqual(await c.ev(`S.orders.map(o=>o.no).sort().join()`), '1,200001');
    await other.ev(`view='sell';render();add(S.items[0].id);S.cart.tb='T3';holdBill()`); await main.wait(9000);
    await main.ev(`window.confirm=()=>false;openBill(S.open[0].id)`); assert.strictEqual(await main.ev(`S.cart.l.length`), 0);
    await main.ev(`wipe(true)`); await main.ev(`M&&document.querySelector('#dx')&&(document.querySelector('#dx').value='DELETE',document.querySelector('#mo .btn.bad').click())`); await main.wait(9000);
    assert.strictEqual(await other.ev(`S.orders.length`), 0);
  } finally { await main.close(); await other.close(); }
});
