/* Order, stock and delivery rules. Used by the browser and by the server, so both always agree.
   Every function takes the app state `S` as its first argument.
   Functions that change things (take, give, notify, cancelIn) are only ever called on a draft copy of the state. */
import { count, today, ymd } from './util';

export const CATS = ['Organic vegetables', 'Herbs', 'Meat', 'Eggs & pantry'];
export const BGS = { 'Organic vegetables': '#e6f4dc', 'Herbs': '#e8f5e4', 'Meat': '#f6e1df', 'Eggs & pantry': '#fbefd0' };
export const MK = { market: { dow: 6, fee: 0 }, stand: { dow: 4, fee: 0 }, door: { dow: 3, fee: 5 } };
export const PAYK = ['cash', 'card'];
export const STEP = { pending: 0, confirmed: 1, adjusted: 1, ready: 2, done: 3 };
export const OPEN = ['pending', 'confirmed', 'adjusted', 'ready'];
export const KC = { dreq: 'w', dfarm: '', doffer: 'w', dcourier: '', dno: 'x', dwd: '', placed: 'w', updated: 'w', cancelled: 'x', farm_ok: '', adjusted: 'w', declined: 'x', ready: '', done: '' };

export const BY = (S, id) => S.items.find(p => p.id === id);
export const shots = p => (p.img && p.img.length ? Math.min(p.img.length, 2) : 2);
export const visible = p => !p.paused && p.until >= ymd(today());
export const catOn = (S, c) => S.prefs.cats[c] !== false;
export const sub = (S, items) => Object.entries(items).reduce((s, [k, q]) => s + ((BY(S, k) || {}).price || 0) * q, 0);
export const feeFor = (m, s) => (MK[m].fee && s < 40 ? MK[m].fee : 0);
export const arranged = o => o.dreq && (o.dreq.state === 'farmer' || o.dreq.state === 'courier');
export const dfee = o => (o.dreq && o.dreq.state === 'courier' && o.dreq.payer === 'customer' ? o.dreq.fee : 0);
export const totalOf = (S, o) => { const s = sub(S, o.items); return arranged(o) ? s + dfee(o) : s + feeFor(o.method, s); };
export const canReq = o => OPEN.includes(o.status) && (o.method !== 'door' || arranged(o));
export const reserved = (S, id) => S.orders.filter(o => OPEN.includes(o.status)).reduce((s, o) => s + (o.items[id] || 0), 0);
export const capFor = (S, id) => {
  const p = BY(S, id);
  let c = p ? p.left : 0;
  if (S.editing) { const o = S.orders.find(x => x.id === S.editing); if (o) c += o.items[id] || 0; }
  return c;
};
export const needsReply = o => o.status === 'pending' || (o.dreq && o.dreq.state === 'requested');
export const FGROUP = {
  pending: needsReply,
  confirmed: o => ['confirmed', 'adjusted'].includes(o.status) && !needsReply(o),
  ready: o => o.status === 'ready' && !needsReply(o),
  done: o => ['done', 'declined', 'cancelled'].includes(o.status),
};

/* ---- changes (call on a draft only) ---- */
export const take = (S, items) => { for (const [k, q] of Object.entries(items)) { const p = BY(S, k); if (p) p.left = Math.max(0, p.left - q); } };
export const give = (S, items) => { for (const [k, q] of Object.entries(items)) { const p = BY(S, k); if (p) p.left += q; } };

export function msg(S, o, kind, x) {
  x = x || {};
  const d = o.dreq || {};
  return {
    addr: d.addr || '', win: d.window || '', fee: d.fee || 0, id: o.id, kind, at: Date.now(), date: o.date,
    method: o.method, pay: o.pay, notes: o.notes, total: totalOf(S, o), items: Object.assign({}, o.items),
    c: count(o.items), note: x.note || '', sub: x.sub || '', to: o.phone, cust: o.cust,
  };
}
export const notify = (S, o, kind, x) => { S.msgs.unshift(msg(S, o, kind, x)); };

/* Cancels an order: stock goes back on sale and the customer gets a message. */
export function cancelIn(S, id) {
  const o = S.orders.find(x => x.id === id);
  if (!o) return null;
  give(S, o.items);
  o.status = 'cancelled';
  notify(S, o, 'cancelled');
  if (S.editing === id) { S.editing = null; S.cart = {}; }
  return o;
}
