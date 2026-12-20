/* A tiny in-memory stand-in for the DynamoDB layer. Used by the tests; it follows the same rules as the real one:
   writes are all-or-nothing and fail with ConflictError if a record changed since it was read. */
import { ConflictError } from './api';

const clone = v => JSON.parse(JSON.stringify(v));

export function createMemoryDb() {
  const t = { product: new Map(), order: new Map(), msg: [], sub: new Map() };
  let counter = 1000;
  let writes = 0;
  return {
    t,
    get writes() { return writes; },
    beforeWrite: null, // tests can set a function to run just before a write, to simulate someone else acting in between
    async listProducts() { return [...t.product.values()].map(clone); },
    async getOrder(id) { const r = t.order.get(Number(id)); return r ? clone(r) : null; },
    async listOrders() { return [...t.order.values()].map(clone); },
    async listForCustomer(cust) {
      return {
        orders: [...t.order.values()].filter(o => o.cust === cust).map(clone),
        msgs: t.msg.filter(m => m.cust === cust).map(clone),
      };
    },
    async listSubs() { return [...t.sub.keys()]; },
    async allocId() { counter += 1; return counter; },
    async write(ops) {
      if (this.beforeWrite) { const f = this.beforeWrite; this.beforeWrite = null; await f(); }
      const store = { product: t.product, order: t.order, sub: t.sub };
      const keyOf = (kind, r) => (kind === 'sub' ? r.email : r.id);
      for (const op of ops) { // check everything first
        if (op.type !== 'put' || op.kind === 'msg') continue;
        const cur = store[op.kind].get(keyOf(op.kind, op.record));
        if (op.expectV === null ? !!cur : !cur || (cur.v || 0) !== op.expectV) throw new ConflictError();
      }
      for (const op of ops) {
        if (op.kind === 'msg') { t.msg.push(clone(op.record)); continue; }
        const k = keyOf(op.kind, op.record);
        if (op.type === 'delete') store[op.kind].delete(k);
        else store[op.kind].set(k, { ...clone(op.record), v: (op.expectV || 0) + 1 });
      }
      writes += 1;
    },
  };
}
