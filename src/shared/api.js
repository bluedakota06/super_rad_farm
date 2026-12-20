/* The server side of the app, independent of AWS: it works with a small `db` object so it can be tested
   with an in-memory database and run in Lambda with DynamoDB.

   db.listProducts()            -> [product records]
   db.getOrder(id)              -> order record | null
   db.listOrders()              -> [order records]          (farmer view)
   db.listForCustomer(hash)     -> { orders: [...], msgs: [...] }
   db.listSubs()                -> [email]
   db.allocId()                 -> next order number
   db.write(ops)                -> applies all ops or none; throws ConflictError if a record changed since it was read
       op: { type: 'put', kind: 'product'|'order'|'msg'|'sub', record, expectV }   expectV null = must be new
           { type: 'delete', kind: 'sub', record }
   Records carry a version number `v` that the db maintains. */
import { createHash } from 'crypto';
import { ApiError, applyAction, needsOf } from './core';

export class ConflictError extends Error {}

const TOKEN = /^[A-Za-z0-9_-]{32,200}$/;
export const hashToken = t => (typeof t === 'string' && TOKEN.test(t) ? createHash('sha256').update('superrad:' + t).digest('hex') : null);

const INTERNAL = ['v', 'cust'];
const plain = r => { const o = {}; for (const k of Object.keys(r)) if (!INTERNAL.includes(k)) o[k] = r[k]; return o; };
const json = v => JSON.parse(JSON.stringify(v));
const newestFirst = (a, b) => b.id - a.id;

export function createApi(db, { maxTries = 4 } = {}) {
  /* What the screens show. farmer: everything. customer: all products, plus only that customer's orders and messages. */
  async function sync({ scope, token, isFarmer }) {
    const items = (await db.listProducts()).map(plain);
    if (scope === 'farmer') {
      if (!isFarmer) return fail('forbidden');
      const orders = (await db.listOrders()).sort(newestFirst).map(plain);
      return ok({ items, orders, msgs: [], subs: (await db.listSubs()).sort() });
    }
    const cust = hashToken(token);
    if (!cust) return ok({ items, orders: [], msgs: [], subs: [] });
    const mine = await db.listForCustomer(cust);
    return ok({
      items,
      orders: mine.orders.sort(newestFirst).map(plain),
      msgs: mine.msgs.sort((a, b) => b.at - a.at).map(plain),
      subs: [],
    });
  }

  async function act({ action, payload, token, isFarmer }) {
    const need = needsOf(action, payload);
    if (!need) return fail('invalid', { field: 'action' });
    const actor = { farmer: !!isFarmer, cust: hashToken(token) };
    let newId = null;
    try {
      for (let attempt = 0; attempt < maxTries; attempt++) {
        const S = { items: await db.listProducts(), orders: [], msgs: [], subs: [], next: 0 };
        if (need.orderId != null) {
          const rec = await db.getOrder(need.orderId);
          if (rec) S.orders.push(rec);
        }
        if (need.subs) S.subs = await db.listSubs();
        if (need.newId) { if (newId == null) newId = await db.allocId(); S.next = newId; }
        const before = json(S);
        const result = applyAction(S, actor, action, payload, { allowDataUrls: false });
        try {
          await db.write(diff(before, S));
          return ok(result);
        } catch (e) {
          if (e instanceof ConflictError) continue; // somebody else changed the same record: read again and redo
          throw e;
        }
      }
    } catch (e) {
      if (e instanceof ApiError) return fail(e.code, e.detail);
      throw e;
    }
    return fail('conflict');
  }

  return { sync, act };
}

const ok = result => ({ ok: true, result });
const fail = (code, detail) => ({ ok: false, code, detail });

/* The writes needed to turn `before` into `after`: only changed records, each checked against the version that was read. */
export function diff(before, after) {
  const ops = [];
  const changed = (kind, list, was) => {
    const old = new Map(was.map(r => [r.id, r]));
    for (const r of list) {
      const b = old.get(r.id);
      if (!b) ops.push({ type: 'put', kind, record: r, expectV: null });
      else if (JSON.stringify(b) !== JSON.stringify(r)) ops.push({ type: 'put', kind, record: r, expectV: b.v || 0 });
    }
  };
  changed('product', after.items, before.items);
  changed('order', after.orders, before.orders);
  for (const m of after.msgs) ops.push({ type: 'put', kind: 'msg', record: m, expectV: null });
  for (const e of after.subs) if (!before.subs.includes(e)) ops.push({ type: 'put', kind: 'sub', record: { email: e }, expectV: null });
  for (const e of before.subs) if (!after.subs.includes(e)) ops.push({ type: 'delete', kind: 'sub', record: { email: e } });
  return ops;
}
