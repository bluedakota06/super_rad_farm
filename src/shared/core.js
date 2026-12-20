/* Every action the app can take, with its checks. Runs in the browser (demo mode) and in the AWS Lambda (cloud mode),
   so the rules are written once.

   applyAction(S, actor, action, payload)
     S       the data it works on: { items, orders, msgs, next, subs } (changed in place; pass a copy)
     actor   who is asking: { open: true }  demo mode, anything goes
                            { farmer: true } a signed-in farmer
                            { cust: '<hash>' } a customer (only sees and changes their own orders)
     result  whatever the action returns (for example the new order number)

   Checks all happen BEFORE anything is changed, so a refused action leaves S untouched.
   Refusals throw ApiError(code, detail). Codes: invalid, stock, locked, not_found, forbidden. */
import {
  BGS, BY, CATS, MK, PAYK, canReq, cancelIn, give, notify, take, visible,
} from './rules';
import { sampleProducts } from './products';
import { count, nextDow, plus, today, ymd } from './util';

export class ApiError extends Error {
  constructor(code, detail) { super(code); this.name = 'ApiError'; this.code = code; this.detail = detail; }
}
const fail = (code, detail) => { throw new ApiError(code, detail); };

/* ---------- input checks ---------- */
const text = (v, max, field) => {
  if (v == null || v === '') return '';
  if (typeof v !== 'string' || v.length > max) fail('invalid', { field });
  return v.trim();
};
const whole = (v, min, max, field) => {
  const n = Number(v);
  if (v === '' || v == null || !Number.isInteger(n) || n < min || n > max) fail('invalid', { field });
  return n;
};
const oneOf = (v, list, field) => { if (!list.includes(v)) fail('invalid', { field }); return v; };
const IMG = /^(images|product-photos)\/[\w.-]+$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function cleanItems(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) fail('invalid', { field: 'items' });
  const out = {};
  let total = 0, n = 0;
  for (const [k, q] of Object.entries(raw)) {
    if (!/^[\w-]{1,40}$/.test(k)) fail('invalid', { field: 'items' });
    const qty = whole(q, 0, 99, 'items');
    if (qty > 0) {
      out[k] = qty; total += qty; n += 1;
      if (n > 40 || total > 300) fail('invalid', { field: 'items' });
    }
  }
  return out;
}

function cleanImages(raw, allowDataUrls) {
  if (raw == null) return [];
  if (!Array.isArray(raw) || raw.length > 2) fail('invalid', { field: 'img' });
  return raw.map(src => {
    if (typeof src !== 'string') fail('invalid', { field: 'img' });
    if (IMG.test(src)) return src;
    if (allowDataUrls && /^data:image\/(jpeg|png|webp);base64,/.test(src)) return src;
    return fail('invalid', { field: 'img' });
  });
}

/* ---------- who may do what ---------- */
const isFarmer = a => !!(a.farmer || a.open);
const owns = (a, o) => !!(a.open || (a.cust && o.cust === a.cust));

function orderOf(S, actor, id, farmerOnly) {
  const o = S.orders.find(x => x.id === Number(id));
  if (!o) return fail('not_found');
  if (farmerOnly ? !isFarmer(actor) : !owns(actor, o)) return fail('not_found');
  return o;
}
const productOf = (S, id) => BY(S, id) || fail('not_found');
const needStatus = (o, list) => { if (!list.includes(o.status)) fail('locked', { status: o.status }); };

/* ---------- customer actions ---------- */
function placeOrder(S, actor, p) {
  const f = p.form || {};
  const name = text(f.name, 100, 'name'), phone = text(f.phone, 40, 'phone'), notes = text(f.notes, 500, 'notes');
  if (!name) fail('invalid', { field: 'name' });
  if (phone.replace(/\D/g, '').length < 10) fail('invalid', { field: 'phone' });
  oneOf(f.method, Object.keys(MK), 'method');
  oneOf(f.pay, PAYK, 'pay');
  const items = cleanItems(p.items);

  let old = null;
  if (p.editingId != null) {
    old = orderOf(S, actor, p.editingId);
    needStatus(old, ['pending']);
  }
  if (!old && !count(items)) fail('invalid', { field: 'items' });

  const over = [];
  for (const [k, q] of Object.entries(items)) {
    const prod = BY(S, k);
    if (!prod) { fail('invalid', { field: 'items' }); continue; }
    const had = old ? (old.items[k] || 0) : 0;
    const cap = prod.left + had;
    if (q > cap || (q > had && !visible(prod))) over.push({ id: k, cap: q > had && !visible(prod) ? had : cap });
  }
  if (over.length) fail('stock', over);

  const date = nextDow(MK[f.method].dow);
  if (old) {
    if (!count(items)) { cancelIn(S, old.id); return { orderId: old.id, cancelled: true }; }
    give(S, old.items); take(S, items);
    Object.assign(old, { items, orig: Object.assign({}, items), method: f.method, pay: f.pay, notes, name, phone, date });
    notify(S, old, 'updated');
    return { orderId: old.id, updated: true };
  }
  take(S, items);
  const o = {
    id: S.next++, items, orig: Object.assign({}, items), method: f.method, pay: f.pay, notes, name, phone,
    status: 'pending', paid: false, date, placed: Date.now(),
  };
  if (actor.cust) o.cust = actor.cust;
  S.orders.unshift(o);
  notify(S, o, 'placed');
  return { orderId: o.id };
}

function cancelOrder(S, actor, p) {
  const o = orderOf(S, actor, p.orderId);
  needStatus(o, ['pending']);
  cancelIn(S, o.id);
  return { orderId: o.id };
}

const LIVE_REQ = ['requested', 'offer', 'farmer', 'courier'];
function requestDelivery(S, actor, p) {
  const o = orderOf(S, actor, p.orderId);
  if (!canReq(o) || (o.dreq && LIVE_REQ.includes(o.dreq.state))) fail('locked');
  const addr = text(p.addr, 200, 'addr');
  if (!addr) fail('invalid', { field: 'addr' });
  const reason = p.reason ? oneOf(p.reason, ['car', 'sick', 'sched', 'other'], 'reason') : '';
  const cnote = text(p.cnote, 300, 'cnote');
  o.dreq = { state: 'requested', addr, reason, cnote, at: Date.now() };
  notify(S, o, 'dreq');
  return { orderId: o.id };
}
function withdrawDelivery(S, actor, p) {
  const o = orderOf(S, actor, p.orderId);
  if (!o.dreq || o.dreq.state !== 'requested') fail('locked');
  o.dreq.state = 'withdrawn';
  notify(S, o, 'dwd');
  return { orderId: o.id };
}
function acceptCourier(S, actor, p) {
  const o = orderOf(S, actor, p.orderId);
  if (!o.dreq || o.dreq.state !== 'offer') fail('locked');
  o.dreq.state = 'courier';
  o.pmethod = o.pmethod || o.method;
  o.method = 'door';
  notify(S, o, 'dcourier');
  return { orderId: o.id };
}
function keepPickup(S, actor, p) {
  const o = orderOf(S, actor, p.orderId);
  if (!o.dreq || o.dreq.state !== 'offer') fail('locked');
  o.dreq.state = 'withdrawn';
  notify(S, o, 'dwd');
  return { orderId: o.id };
}

function subscribe(S, actor, p) {
  const e = text(p.email, 200, 'email').toLowerCase();
  if (!EMAIL.test(e)) fail('invalid', { field: 'email' });
  if (!S.subs.includes(e)) S.subs.push(e);
  return { email: e };
}
function unsubscribe(S, actor, p) {
  const e = text(p.email, 200, 'email').toLowerCase();
  S.subs = S.subs.filter(x => x !== e);
  return { email: e };
}

/* ---------- farmer: orders ---------- */
function confirmOrder(S, actor, p) {
  const o = orderOf(S, actor, p.orderId, true);
  needStatus(o, ['pending']);
  o.status = 'confirmed';
  notify(S, o, 'farm_ok');
  return { orderId: o.id };
}
function adjustOrder(S, actor, p) {
  const o = orderOf(S, actor, p.orderId, true);
  needStatus(o, ['pending']);
  const note = text(p.note, 300, 'note'), sub = text(p.sub, 200, 'sub');
  const q = p.quantities && typeof p.quantities === 'object' ? p.quantities : fail('invalid', { field: 'quantities' });
  const next = {}, back = {};
  for (const k of Object.keys(o.items)) {
    const nq = q[k] == null ? o.items[k] : whole(q[k], 0, o.items[k], 'quantities');
    back[k] = o.items[k] - nq;
    if (nq > 0) next[k] = nq;
  }
  give(S, back);
  o.items = next;
  o.fnote = note; o.fsub = sub;
  if (!count(next)) { o.status = 'declined'; notify(S, o, 'declined', { note }); } else { o.status = 'adjusted'; notify(S, o, 'adjusted', { note, sub }); }
  return { orderId: o.id, declined: !count(next) };
}
function declineOrder(S, actor, p) {
  const o = orderOf(S, actor, p.orderId, true);
  needStatus(o, ['pending']);
  const note = text(p.note, 300, 'note');
  give(S, o.items);
  o.fnote = note;
  o.status = 'declined';
  notify(S, o, 'declined', { note });
  return { orderId: o.id };
}
function markReady(S, actor, p) {
  const o = orderOf(S, actor, p.orderId, true);
  needStatus(o, ['confirmed', 'adjusted']);
  o.status = 'ready';
  notify(S, o, 'ready');
  return { orderId: o.id, method: o.method };
}
function markDone(S, actor, p) {
  const o = orderOf(S, actor, p.orderId, true);
  needStatus(o, ['ready']);
  o.status = 'done';
  notify(S, o, 'done');
  return { orderId: o.id, method: o.method };
}
function togglePaid(S, actor, p) {
  const o = orderOf(S, actor, p.orderId, true);
  needStatus(o, ['confirmed', 'adjusted', 'ready', 'done']);
  o.paid = !o.paid;
  return { orderId: o.id, paid: o.paid };
}
function replyDelivery(S, actor, p) {
  const o = orderOf(S, actor, p.orderId, true);
  const d = o.dreq;
  if (!d || d.state !== 'requested') fail('locked');
  const mode = oneOf(p.mode, ['farmer', 'courier', 'no'], 'mode');
  const note = text(p.note, 300, 'note');
  const win = text(p.win, 100, 'win');
  const payer = p.payer ? oneOf(p.payer, ['customer', 'farm'], 'payer') : 'customer';
  const fee = Math.min(500, Math.max(0, Math.round(+p.fee * 100) / 100 || 0));
  d.note = note;
  if (mode === 'no') {
    d.state = 'no';
    notify(S, o, 'dno', { note });
  } else {
    d.window = win || 'Saturday';
    if (mode === 'farmer') {
      d.state = 'farmer'; o.pmethod = o.pmethod || o.method; o.method = 'door';
      notify(S, o, 'dfarm', { note });
    } else {
      d.fee = fee; d.payer = payer;
      if (payer === 'farm') {
        d.state = 'courier'; o.pmethod = o.pmethod || o.method; o.method = 'door';
        notify(S, o, 'dcourier', { note });
      } else {
        d.state = 'offer';
        notify(S, o, 'doffer', { note });
      }
    }
  }
  return { orderId: o.id, name: o.name };
}

/* ---------- farmer: harvest ---------- */
function stepStock(S, actor, p) {
  const prod = productOf(S, p.id);
  prod.left = Math.max(0, prod.left + oneOf(Number(p.delta), [-1, 1], 'delta'));
  return { left: prod.left };
}
function setStock(S, actor, p) {
  const prod = productOf(S, p.id);
  prod.left = whole(Math.max(0, Math.floor(Number(p.left) || 0)), 0, 100000, 'left');
  return { left: prod.left };
}
function setPrice(S, actor, p) {
  const prod = productOf(S, p.id);
  const n = Number(p.price);
  if (n > 0 && n <= 10000) prod.price = Math.round(n * 100) / 100;
  return { price: prod.price };
}
function togglePause(S, actor, p) {
  const prod = productOf(S, p.id);
  prod.paused = !prod.paused;
  return { paused: prod.paused };
}
function extendProduct(S, actor, p) {
  const prod = productOf(S, p.id);
  const d = today(); d.setDate(d.getDate() + 7);
  prod.until = ymd(d);
  return { until: prod.until };
}
function saveProduct(S, actor, p, opts) {
  const prod = productOf(S, p.id);
  const desc = text(p.desc, 500, 'desc'), note = text(p.note, 500, 'note');
  const img = cleanImages(p.img, opts.allowDataUrls);
  prod.desc = desc; prod.note = note;
  if (img.length) prod.img = img; else {
    delete prod.img;
    if (!prod.art) { prod.art = ['crate']; prod.bg = prod.bg || BGS[prod.cat]; }
  }
  return { id: prod.id };
}
function addProduct(S, actor, p, opts) {
  const name = text(p.name, 100, 'name');
  if (!name) fail('invalid', { field: 'name' });
  const cat = oneOf(p.cat, CATS, 'cat');
  const price = Math.round(Number(p.price) * 100) / 100;
  if (!(price > 0 && price <= 10000)) fail('invalid', { field: 'price' });
  const unit = text(p.unit, 30, 'unit');
  if (!unit) fail('invalid', { field: 'unit' });
  const left = whole(p.left, 1, 100000, 'left');
  const until = typeof p.until === 'string' && DATE.test(p.until) ? p.until : fail('invalid', { field: 'until' });
  const desc = text(p.desc, 500, 'desc'), note = text(p.note, 500, 'note');
  const img = cleanImages(p.img, opts.allowDataUrls);
  const id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const prod = { id, name, cat, price, unit, bg: BGS[cat], left, paused: false, until, desc, note, fresh: 'Just posted' };
  if (img.length) prod.img = img; else prod.art = ['crate'];
  S.items.unshift(prod);
  return { id, name };
}
function loadSample(S) {
  if (S.items.length) return { added: 0 };
  const items = sampleProducts(plus(6));
  S.items.push(...items);
  return { added: items.length };
}

/* ---------- the list of actions ---------- */
/* who: 'farmer' (signed-in farmer only), 'customer' (needs a customer id), 'anyone'.
   needs: what the server must load first. orderId / editingId name the payload field holding an order number. */
const ACTIONS = {
  placeOrder: { who: 'customer', run: placeOrder },
  cancelOrder: { who: 'customer', run: cancelOrder, order: 'orderId' },
  requestDelivery: { who: 'customer', run: requestDelivery, order: 'orderId' },
  withdrawDelivery: { who: 'customer', run: withdrawDelivery, order: 'orderId' },
  acceptCourier: { who: 'customer', run: acceptCourier, order: 'orderId' },
  keepPickup: { who: 'customer', run: keepPickup, order: 'orderId' },
  subscribe: { who: 'anyone', run: subscribe, subs: true },
  unsubscribe: { who: 'anyone', run: unsubscribe, subs: true },

  confirmOrder: { who: 'farmer', run: confirmOrder, order: 'orderId' },
  adjustOrder: { who: 'farmer', run: adjustOrder, order: 'orderId' },
  declineOrder: { who: 'farmer', run: declineOrder, order: 'orderId' },
  markReady: { who: 'farmer', run: markReady, order: 'orderId' },
  markDone: { who: 'farmer', run: markDone, order: 'orderId' },
  togglePaid: { who: 'farmer', run: togglePaid, order: 'orderId' },
  replyDelivery: { who: 'farmer', run: replyDelivery, order: 'orderId' },

  stepStock: { who: 'farmer', run: stepStock },
  setStock: { who: 'farmer', run: setStock },
  setPrice: { who: 'farmer', run: setPrice },
  togglePause: { who: 'farmer', run: togglePause },
  extendProduct: { who: 'farmer', run: extendProduct },
  saveProduct: { who: 'farmer', run: saveProduct },
  addProduct: { who: 'farmer', run: addProduct },
  loadSample: { who: 'farmer', run: loadSample },
};
ACTIONS.placeOrder.order = 'editingId';

export const actionNames = Object.keys(ACTIONS);

/* What the server must load before running an action: the one order it touches (if any), the mailing list, a new order number. */
export function needsOf(action, payload) {
  const a = ACTIONS[action];
  if (!a) return null;
  const id = a.order && payload ? payload[a.order] : null;
  return {
    orderId: id != null ? Number(id) : null,
    subs: !!a.subs,
    newId: action === 'placeOrder' && (!payload || payload.editingId == null),
  };
}

/* opts.allowDataUrls: demo mode keeps photos inside the saved data; the server only accepts photo files stored in S3. */
export function applyAction(S, actor, action, payload, opts = {}) {
  const a = ACTIONS[action];
  if (!a) fail('invalid', { field: 'action' });
  if (a.who === 'farmer' && !isFarmer(actor)) fail('forbidden');
  if (a.who === 'customer' && !actor.open && !actor.cust) fail('forbidden');
  return a.run(S, actor, payload && typeof payload === 'object' ? payload : {}, opts);
}
