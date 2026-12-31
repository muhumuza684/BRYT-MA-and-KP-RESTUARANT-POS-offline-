// Merging entries from several computers. Pure logic: applying an entry twice, or out of order, is safe.
const KEY = { orders: o => o.code + '|' + o.t, exp: x => x.id, prints: p => `${p.t}|${p.no}|${p.k}`, closes: c => c.d + '|' + c.t };
const VOIDED = ['st', 'vby', 'why', 'vwhy', 'vt'];
function merge(cur, next) {
  const out = { ...cur, ...next };
  if (cur.st === 'VOID' && next.st !== 'VOID') for (const f of VOIDED) if (f in cur) out[f] = cur[f];   // a void is never undone
  return out;
}
function apply(state, op) {
  const d = op.data;
  if (op.type === 'reset') { for (const l in KEY) state[l] = []; state.open = []; state.gone = {}; }
  else if (op.type === 'holdDel' || op.type === 'holdPut') {
    state.open = state.open || []; state.gone = state.gone || {};
    if (op.type === 'holdDel') { state.gone[d.id] = 1; state.open = state.open.filter(b => b.id !== d.id); }
    else if (!state.gone[d.id] && !state.open.some(b => b.id === d.id)) state.open.push(d);
  } else if (KEY[op.type]) {
    const a = state[op.type] = state[op.type] || [], i = a.findIndex(x => KEY[op.type](x) === KEY[op.type](d));
    if (i < 0) a.push({ ...d }); else a[i] = merge(a[i], d);
  }
  return state;
}
module.exports = { apply };
