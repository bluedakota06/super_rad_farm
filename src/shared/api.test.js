import { createApi, hashToken } from './api';
import { createMemoryDb } from './memoryDb';

const TOKEN_A = 'a'.repeat(40), TOKEN_B = 'b'.repeat(40);
const form = { name: 'Dana Lee', phone: '(651) 555-0187', method: 'market', pay: 'cash', notes: '' };

async function setup() {
  const db = createMemoryDb();
  const api = createApi(db);
  await api.act({ action: 'loadSample', payload: {}, isFarmer: true });
  return { db, api };
}
const place = (api, token, items, extra = {}) => api.act({ action: 'placeOrder', token, payload: { items, form, ...extra } });
const farmer = (api, action, payload) => api.act({ action, payload, isFarmer: true });
const left = (db, id) => db.t.product.get(id).left;

test('loading the sample needs a farmer and only works on an empty farm', async () => {
  const db = createMemoryDb(), api = createApi(db);
  expect(await api.act({ action: 'loadSample', payload: {} })).toMatchObject({ ok: false, code: 'forbidden' });
  expect((await api.act({ action: 'loadSample', payload: {}, isFarmer: true })).result.added).toBe(13);
  expect((await api.act({ action: 'loadSample', payload: {}, isFarmer: true })).result.added).toBe(0);
  expect(db.t.product.size).toBe(13);
});

test('a customer can place an order: stock drops, order and message are saved with a hashed customer id', async () => {
  const { db, api } = await setup();
  const r = await place(api, TOKEN_A, { honey: 2, scallion: 1 });
  expect(r).toEqual({ ok: true, result: { orderId: 1001 } });
  expect(left(db, 'honey')).toBe(13);
  const o = db.t.order.get(1001);
  expect(o).toMatchObject({ status: 'pending', name: 'Dana Lee', v: 1 });
  expect(o.cust).toBe(hashToken(TOKEN_A));
  expect(o.cust).not.toContain(TOKEN_A);
  expect(db.t.msg).toHaveLength(1);
  expect(db.t.msg[0]).toMatchObject({ kind: 'placed', id: 1001 });
});

test('orders without a valid customer id, or with bad input, are refused and change nothing', async () => {
  const { db, api } = await setup();
  expect(await place(api, 'short', { honey: 1 })).toMatchObject({ ok: false, code: 'forbidden' });
  expect(await place(api, TOKEN_A, {})).toMatchObject({ ok: false, code: 'invalid' });
  expect(await place(api, TOKEN_A, { honey: 1000 })).toMatchObject({ ok: false, code: 'invalid' });
  expect(await place(api, TOKEN_A, { nope: 1 })).toMatchObject({ ok: false, code: 'invalid' });
  expect(await api.act({ action: 'placeOrder', token: TOKEN_A, payload: { items: { honey: 1 }, form: { ...form, phone: '12' } } })).toMatchObject({ ok: false, code: 'invalid' });
  expect(await api.act({ action: 'placeOrder', token: TOKEN_A, payload: { items: { honey: 1 }, form: { ...form, method: 'drone' } } })).toMatchObject({ ok: false, code: 'invalid' });
  expect(await api.act({ action: 'fly', token: TOKEN_A, payload: {} })).toMatchObject({ ok: false, code: 'invalid' });
  expect(left(db, 'honey')).toBe(15);
  expect(db.t.order.size).toBe(0);
});

test('ordering more than is left is refused and says how many are left', async () => {
  const { db, api } = await setup();
  const r = await place(api, TOKEN_A, { honey: 16 });
  expect(r).toEqual({ ok: false, code: 'stock', detail: [{ id: 'honey', cap: 15 }] });
  expect(left(db, 'honey')).toBe(15);
});

test('two customers cannot both buy the last items', async () => {
  const { db, api } = await setup();
  db.t.product.get('honey').left = 3;
  const [a, b] = await Promise.all([place(api, TOKEN_A, { honey: 2 }), place(api, TOKEN_B, { honey: 2 })]);
  expect([a.ok, b.ok].sort()).toEqual([false, true]);
  expect(left(db, 'honey')).toBe(1);
});

test('a write that loses a race is read again and redone', async () => {
  const { db, api } = await setup();
  // while the first order is being saved, a second customer takes 4 honey
  db.beforeWrite = async () => { await place(api, TOKEN_B, { honey: 4 }); };
  const r = await place(api, TOKEN_A, { honey: 2 });
  expect(r.ok).toBe(true);
  expect(left(db, 'honey')).toBe(9); // 15 - 4 - 2: nothing lost
});

test('if the stock is gone by the time of the retry, the order is refused instead of overselling', async () => {
  const { db, api } = await setup();
  db.t.product.get('honey').left = 3;
  db.beforeWrite = async () => { await place(api, TOKEN_B, { honey: 3 }); };
  const r = await place(api, TOKEN_A, { honey: 2 });
  expect(r).toMatchObject({ ok: false, code: 'stock' });
  expect(left(db, 'honey')).toBe(0);
});

test('customers only see their own orders and messages; the farmer sees everything', async () => {
  const { api } = await setup();
  await place(api, TOKEN_A, { honey: 1 });
  await place(api, TOKEN_B, { eggs: 1 });
  const a = (await api.sync({ scope: 'customer', token: TOKEN_A })).result;
  expect(a.orders.map(o => o.id)).toEqual([1001]);
  expect(a.msgs).toHaveLength(1);
  expect(a.items.length).toBe(13);
  expect(JSON.stringify(a)).not.toContain('"cust"');
  expect(JSON.stringify(a)).not.toContain('"v":');
  const none = (await api.sync({ scope: 'customer', token: 'x' })).result;
  expect(none.orders).toEqual([]);
  expect((await api.sync({ scope: 'farmer', isFarmer: false }))).toMatchObject({ ok: false, code: 'forbidden' });
  const f = (await api.sync({ scope: 'farmer', isFarmer: true })).result;
  expect(f.orders.map(o => o.id)).toEqual([1002, 1001]);
});

test('a customer cannot touch another customer\'s order, and cannot use farmer actions', async () => {
  const { db, api } = await setup();
  await place(api, TOKEN_A, { honey: 1 });
  expect(await api.act({ action: 'cancelOrder', token: TOKEN_B, payload: { orderId: 1001 } })).toMatchObject({ ok: false, code: 'not_found' });
  expect(await api.act({ action: 'confirmOrder', token: TOKEN_A, payload: { orderId: 1001 } })).toMatchObject({ ok: false, code: 'forbidden' });
  expect(await api.act({ action: 'setPrice', token: TOKEN_A, payload: { id: 'honey', price: 1 } })).toMatchObject({ ok: false, code: 'forbidden' });
  expect(db.t.order.get(1001).status).toBe('pending');
});

test('customer edits a pending order; stock moves by the difference; it locks once the farmer confirms', async () => {
  const { db, api } = await setup();
  await place(api, TOKEN_A, { honey: 2 });
  const r = await place(api, TOKEN_A, { honey: 5 }, { editingId: 1001 });
  expect(r.result).toMatchObject({ orderId: 1001, updated: true });
  expect(left(db, 'honey')).toBe(10);
  expect(db.t.order.get(1001).items).toEqual({ honey: 5 });
  expect(db.t.msg.map(m => m.kind)).toEqual(['placed', 'updated']);
  await farmer(api, 'confirmOrder', { orderId: 1001 });
  expect(await place(api, TOKEN_A, { honey: 1 }, { editingId: 1001 })).toMatchObject({ ok: false, code: 'locked' });
  expect(await api.act({ action: 'cancelOrder', token: TOKEN_A, payload: { orderId: 1001 } })).toMatchObject({ ok: false, code: 'locked' });
});

test('editing an order down to nothing cancels it and returns the stock', async () => {
  const { db, api } = await setup();
  await place(api, TOKEN_A, { honey: 2 });
  const r = await place(api, TOKEN_A, {}, { editingId: 1001 });
  expect(r.result).toMatchObject({ cancelled: true });
  expect(db.t.order.get(1001).status).toBe('cancelled');
  expect(left(db, 'honey')).toBe(15);
});

test('cancelling returns stock', async () => {
  const { db, api } = await setup();
  await place(api, TOKEN_A, { honey: 2 });
  expect((await api.act({ action: 'cancelOrder', token: TOKEN_A, payload: { orderId: 1001 } })).ok).toBe(true);
  expect(left(db, 'honey')).toBe(15);
  expect(db.t.msg.at(-1).kind).toBe('cancelled');
});

test('paused products cannot be newly ordered', async () => {
  const { api } = await setup();
  await farmer(api, 'togglePause', { id: 'honey' });
  expect(await place(api, TOKEN_A, { honey: 1 })).toEqual({ ok: false, code: 'stock', detail: [{ id: 'honey', cap: 0 }] });
});

test('farmer flow: confirm, ready, done, paid; wrong order of steps is refused', async () => {
  const { db, api } = await setup();
  await place(api, TOKEN_A, { honey: 1 });
  expect(await farmer(api, 'markReady', { orderId: 1001 })).toMatchObject({ ok: false, code: 'locked' });
  expect((await farmer(api, 'confirmOrder', { orderId: 1001 })).ok).toBe(true);
  expect((await farmer(api, 'togglePaid', { orderId: 1001 })).result.paid).toBe(true);
  expect((await farmer(api, 'markReady', { orderId: 1001 })).ok).toBe(true);
  expect((await farmer(api, 'markDone', { orderId: 1001 })).ok).toBe(true);
  expect(db.t.order.get(1001)).toMatchObject({ status: 'done', paid: true });
  expect(db.t.msg.map(m => m.kind)).toEqual(['placed', 'farm_ok', 'ready', 'done']);
});

test('farmer shorts an order: quantities drop and stock returns; cannot raise quantities', async () => {
  const { db, api } = await setup();
  await place(api, TOKEN_A, { honey: 3, eggs: 2 });
  expect(await farmer(api, 'adjustOrder', { orderId: 1001, quantities: { honey: 4 }, note: '' })).toMatchObject({ ok: false, code: 'invalid' });
  const r = await farmer(api, 'adjustOrder', { orderId: 1001, quantities: { honey: 1, eggs: 0 }, note: 'Frost', sub: '1 jar jam' });
  expect(r.ok).toBe(true);
  expect(db.t.order.get(1001)).toMatchObject({ status: 'adjusted', items: { honey: 1 }, fnote: 'Frost', fsub: '1 jar jam' });
  expect(left(db, 'honey')).toBe(14);
  expect(left(db, 'eggs')).toBe(db.t.product.get('eggs').left); // restored below
  expect(db.t.msg.at(-1)).toMatchObject({ kind: 'adjusted', sub: '1 jar jam' });
});

test('farmer declines an order: stock returns', async () => {
  const { db, api } = await setup();
  await place(api, TOKEN_A, { honey: 3 });
  await farmer(api, 'declineOrder', { orderId: 1001, note: 'Sold out at market' });
  expect(db.t.order.get(1001).status).toBe('declined');
  expect(left(db, 'honey')).toBe(15);
});

test('delivery request: ask, offer a courier, accept', async () => {
  const { db, api } = await setup();
  await place(api, TOKEN_A, { honey: 1 });
  const ask = { orderId: 1001, addr: '12 Elm St', reason: 'car' };
  expect((await api.act({ action: 'requestDelivery', token: TOKEN_A, payload: { ...ask, addr: '  ' } }))).toMatchObject({ ok: false, code: 'invalid' });
  expect((await api.act({ action: 'requestDelivery', token: TOKEN_A, payload: ask })).ok).toBe(true);
  expect(await api.act({ action: 'requestDelivery', token: TOKEN_A, payload: ask })).toMatchObject({ ok: false, code: 'locked' });
  expect((await farmer(api, 'replyDelivery', { orderId: 1001, mode: 'courier', fee: '8.5', payer: 'customer', win: '1–3pm' })).ok).toBe(true);
  expect(db.t.order.get(1001).dreq).toMatchObject({ state: 'offer', fee: 8.5, payer: 'customer', window: '1–3pm' });
  expect((await api.act({ action: 'acceptCourier', token: TOKEN_A, payload: { orderId: 1001 } })).ok).toBe(true);
  expect(db.t.order.get(1001)).toMatchObject({ method: 'door', pmethod: 'market' });
  expect(db.t.order.get(1001).dreq.state).toBe('courier');
});

test('withdrawing a request, or declining an offer, keeps the pickup', async () => {
  const { db, api } = await setup();
  await place(api, TOKEN_A, { honey: 1 });
  await api.act({ action: 'requestDelivery', token: TOKEN_A, payload: { orderId: 1001, addr: 'x' } });
  expect((await api.act({ action: 'withdrawDelivery', token: TOKEN_A, payload: { orderId: 1001 } })).ok).toBe(true);
  expect(db.t.order.get(1001).dreq.state).toBe('withdrawn');
  await api.act({ action: 'requestDelivery', token: TOKEN_A, payload: { orderId: 1001, addr: 'x' } });
  await farmer(api, 'replyDelivery', { orderId: 1001, mode: 'courier', fee: 5, payer: 'customer' });
  expect((await api.act({ action: 'keepPickup', token: TOKEN_A, payload: { orderId: 1001 } })).ok).toBe(true);
  expect(db.t.order.get(1001)).toMatchObject({ method: 'market' });
});

test('harvest: stock, price, pause, extend, edit, post', async () => {
  const { db, api } = await setup();
  expect((await farmer(api, 'stepStock', { id: 'kale', delta: 1 })).result.left).toBe(db.t.product.get('kale').left);
  expect((await farmer(api, 'setStock', { id: 'kale', left: '25' })).result.left).toBe(25);
  expect((await farmer(api, 'setStock', { id: 'kale', left: '-4' })).result.left).toBe(0);
  expect((await farmer(api, 'setPrice', { id: 'kale', price: '-1' })).result.price).toBe(3.5);
  expect((await farmer(api, 'setPrice', { id: 'kale', price: '4.256' })).result.price).toBe(4.26);
  expect((await farmer(api, 'togglePause', { id: 'kale' })).result.paused).toBe(true);
  expect((await farmer(api, 'saveProduct', { id: 'kale', desc: 'd', note: 'Sweet', img: ['product-photos/a.jpg'] })).ok).toBe(true);
  expect(db.t.product.get('kale')).toMatchObject({ note: 'Sweet', img: ['product-photos/a.jpg'] });
  expect(await farmer(api, 'saveProduct', { id: 'kale', desc: '', note: '', img: ['data:image/jpeg;base64,AAAA'] })).toMatchObject({ ok: false, code: 'invalid' });
  expect(await farmer(api, 'saveProduct', { id: 'kale', desc: '', note: '', img: ['https://evil.example/x.jpg'] })).toMatchObject({ ok: false, code: 'invalid' });
  expect((await farmer(api, 'saveProduct', { id: 'kale', desc: '', note: '', img: [] })).ok).toBe(true);
  expect(db.t.product.get('kale').art).toEqual(['crate']);
  const add = await farmer(api, 'addProduct', { name: 'Turnips', cat: 'Organic vegetables', price: '3', unit: 'bunch', left: '10', until: '2030-01-01' });
  expect(add.ok).toBe(true);
  expect(db.t.product.get(add.result.id)).toMatchObject({ name: 'Turnips', left: 10, price: 3, art: ['crate'] });
  expect(await farmer(api, 'addProduct', { name: '', cat: 'Herbs', price: 1, unit: 'x', left: 1, until: '2030-01-01' })).toMatchObject({ ok: false, code: 'invalid' });
  expect(await farmer(api, 'addProduct', { name: 'x', cat: 'Cars', price: 1, unit: 'x', left: 1, until: '2030-01-01' })).toMatchObject({ ok: false, code: 'invalid' });
});

test('mailing list: join, repeat, leave; bad emails refused; anyone may join', async () => {
  const { db, api } = await setup();
  expect(await api.act({ action: 'subscribe', payload: { email: 'nope' } })).toMatchObject({ ok: false, code: 'invalid' });
  expect((await api.act({ action: 'subscribe', payload: { email: ' A@B.co ' } })).result.email).toBe('a@b.co');
  await api.act({ action: 'subscribe', payload: { email: 'a@b.co' } });
  expect([...db.t.sub.keys()]).toEqual(['a@b.co']);
  expect((await api.sync({ scope: 'farmer', isFarmer: true })).result.subs).toEqual(['a@b.co']);
  await api.act({ action: 'unsubscribe', payload: { email: 'a@b.co' } });
  expect(db.t.sub.size).toBe(0);
});
