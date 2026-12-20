/* Runs the real DynamoDB layer (amplify/functions/api/dynamo.ts) against a small fake of the DynamoDB client,
   then drives the whole server through it. Run:  npm run check:backend
   This checks key layout, index queries, paging and conditional writes. It does not call AWS. */
import assert from 'node:assert/strict';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { createApi } from '../src/shared/api';
import { createDynamoDb } from '../amplify/functions/api/dynamo';

type Item = Record<string, any>;
const table = new Map<string, Item>();
const k = (pk: string, sk: string) => `${pk}\u0000${sk}`;
let sends = 0;

class Canceled extends Error {
  name = 'TransactionCanceledException';
  CancellationReasons: any[];
  constructor(reasons: any[]) { super('canceled'); this.CancellationReasons = reasons; }
}

const PAGE = 2; // tiny pages so the paging loop is exercised
function send(cmd: any) {
  sends += 1;
  const name = cmd.constructor.name;
  const i = cmd.input;
  if (name === 'GetCommand') { const it = table.get(k(i.Key.pk, i.Key.sk)); return { Item: it && { ...it } }; }
  if (name === 'UpdateCommand') {
    assert.equal(i.UpdateExpression, 'SET #n = if_not_exists(#n, :start) + :one');
    const key = k(i.Key.pk, i.Key.sk);
    const cur = table.get(key) || { ...i.Key };
    cur.n = (cur.n ?? i.ExpressionAttributeValues[':start']) + i.ExpressionAttributeValues[':one'];
    table.set(key, cur);
    return { Attributes: { n: cur.n } };
  }
  if (name === 'QueryCommand') {
    const hashAttr = i.IndexName ? 'gsi1pk' : 'pk';
    if (i.IndexName) assert.equal(i.IndexName, 'byCustomer');
    const pk = i.ExpressionAttributeValues[':pk'];
    const pre = i.ExpressionAttributeValues[':pre'];
    let rows = [...table.values()].filter(r => r[hashAttr] === pk && (!pre || String(r.gsi1sk).startsWith(pre)));
    const sortAttr = i.IndexName ? 'gsi1sk' : 'sk';
    rows.sort((a, b) => String(a[sortAttr]).localeCompare(String(b[sortAttr])));
    let start = 0;
    if (i.ExclusiveStartKey) start = Number(i.ExclusiveStartKey.at);
    const page = rows.slice(start, start + PAGE);
    return { Items: page.map(r => ({ ...r })), LastEvaluatedKey: start + PAGE < rows.length ? { at: start + PAGE } : undefined };
  }
  if (name === 'TransactWriteCommand') {
    const items: any[] = i.TransactItems;
    const reasons = items.map(t => {
      if (!t.Put) return { Code: 'None' };
      const cur = table.get(k(t.Put.Item.pk, t.Put.Item.sk));
      const c = t.Put.ConditionExpression;
      if (c === 'attribute_not_exists(pk)') return { Code: cur ? 'ConditionalCheckFailed' : 'None' };
      if (c === '#v = :v') return { Code: cur && cur.v === t.Put.ExpressionAttributeValues[':v'] ? 'None' : 'ConditionalCheckFailed' };
      return { Code: 'None' };
    });
    if (reasons.some(r => r.Code !== 'None')) throw new Canceled(reasons);
    for (const t of items) {
      if (t.Put) table.set(k(t.Put.Item.pk, t.Put.Item.sk), { ...t.Put.Item });
      if (t.Delete) table.delete(k(t.Delete.Key.pk, t.Delete.Key.sk));
    }
    return {};
  }
  throw new Error('unexpected command ' + name);
}
(DynamoDBDocumentClient as any).from = () => ({ send: async (c: any) => send(c) });

const db = createDynamoDb('FarmTable');
const api = createApi(db);
const A = 'a'.repeat(40), B = 'b'.repeat(40);
const form = { name: 'Dana Lee', phone: '(651) 555-0187', method: 'market', pay: 'cash', notes: '' };
const place = (token: string, items: any) => api.act({ action: 'placeOrder', token, payload: { items, form } });

(async () => {
  assert.equal((await api.act({ action: 'loadSample', payload: {}, isFarmer: true })).ok, true);
  assert.equal(table.size, 13, '13 product rows');
  assert.ok([...table.values()].every(r => r.pk === 'PRODUCT' && r.v === 1));

  const r1: any = await place(A, { honey: 2 });
  assert.deepEqual(r1, { ok: true, result: { orderId: 1001 } });
  const order = table.get(k('ORDER', '0000001001'))!;
  assert.equal(order.status, 'pending'); assert.equal(order.v, 1);
  assert.equal(order.gsi1sk, 'ORDER#0000001001'); assert.match(order.gsi1pk, /^[0-9a-f]{64}$/);
  assert.ok(![...JSON.stringify([...table.values()])].join('').includes(A), 'raw token never stored');
  assert.equal([...table.values()].filter(r => r.pk === 'MSG').length, 1);
  assert.equal(table.get(k('PRODUCT', 'honey'))!.left, 13);
  assert.equal(table.get(k('PRODUCT', 'honey'))!.v, 2);

  // two shoppers race for the last 3 jars
  table.get(k('PRODUCT', 'honey'))!.left = 3;
  const [x, y]: any[] = await Promise.all([place(A, { honey: 2 }), place(B, { honey: 2 })]);
  assert.deepEqual([x.ok, y.ok].sort(), [false, true]);
  assert.equal(table.get(k('PRODUCT', 'honey'))!.left, 1);

  // customer view (index query with paging) and farmer view
  await place(A, { eggs: 1 }); await place(A, { kale: 1 }); await place(B, { scallion: 1 });
  const a: any = (await api.sync({ scope: 'customer', token: A })).result;
  assert.equal(a.orders.length >= 3, true);
  assert.ok(a.msgs.length >= 3);
  assert.ok(a.orders.every((o: any) => o.cust === undefined && o.v === undefined && o.pk === undefined));
  const b: any = (await api.sync({ scope: 'customer', token: B })).result;
  assert.equal(b.orders.length, (y.ok ? 1 : 0) + 1);
  assert.equal(a.items.length, 13);
  const f: any = (await api.sync({ scope: 'farmer', isFarmer: true })).result;
  assert.equal(f.orders.length, a.orders.length + b.orders.length);
  assert.ok(f.orders[0].id > f.orders.at(-1).id, 'newest first');

  // farmer works an order through
  const id = a.orders.at(-1).id;
  for (const action of ['confirmOrder', 'markReady', 'markDone']) assert.equal((await api.act({ action, payload: { orderId: id }, isFarmer: true })).ok, true);
  assert.equal(table.get(k('ORDER', String(id).padStart(10, '0')))!.status, 'done');
  assert.equal(table.get(k('ORDER', String(id).padStart(10, '0')))!.v, 4);

  // mailing list
  await api.act({ action: 'subscribe', payload: { email: 'x@y.co' } });
  assert.deepEqual((await api.sync({ scope: 'farmer', isFarmer: true }) as any).result.subs, ['x@y.co']);
  await api.act({ action: 'unsubscribe', payload: { email: 'x@y.co' } });
  assert.deepEqual((await api.sync({ scope: 'farmer', isFarmer: true }) as any).result.subs, []);

  console.log(`dynamo layer OK (${sends} client calls, ${table.size} rows)`);
})().catch(e => { console.error(e); process.exit(1); });
