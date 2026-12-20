/* DynamoDB version of the `db` object that src/shared/api.js works with.

   One table, keys pk + sk:
     PRODUCT / <product id>
     ORDER   / <order number, zero padded>      (also on index byCustomer)
     MSG     / <time>#<order>#<kind>#<random>    (also on index byCustomer)
     SUB     / <email>
     META    / orderCounter
   Customers are stored only as a hash of their private token (gsi1pk). */
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient, GetCommand, QueryCommand, TransactWriteCommand, UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { ConflictError } from '../../../src/shared/api';

type Rec = Record<string, any>;
const pad = (n: number | string, w = 10) => String(n).padStart(w, '0');
const KEYS = ['pk', 'sk', 'gsi1pk', 'gsi1sk'];
const strip = (item: Rec): Rec => { const o: Rec = {}; for (const k of Object.keys(item)) if (!KEYS.includes(k)) o[k] = item[k]; return o; };

export function createDynamoDb(tableName: string) {
  const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });

  async function queryAll(pk: string, index?: string, extra: Rec = {}): Promise<Rec[]> {
    const out: Rec[] = [];
    let key: Rec | undefined;
    do {
      const r = await doc.send(new QueryCommand({
        TableName: tableName,
        IndexName: index,
        KeyConditionExpression: `${index ? 'gsi1pk' : 'pk'} = :pk${extra.prefix ? ' AND begins_with(gsi1sk, :pre)' : ''}`,
        ExpressionAttributeValues: { ':pk': pk, ...(extra.prefix ? { ':pre': extra.prefix } : {}) },
        ExclusiveStartKey: key,
      }));
      out.push(...(r.Items || []));
      key = r.LastEvaluatedKey;
    } while (key);
    return out;
  }

  const keysFor = (kind: string, r: Rec): Rec => {
    if (kind === 'product') return { pk: 'PRODUCT', sk: r.id };
    if (kind === 'order') return { pk: 'ORDER', sk: pad(r.id), gsi1pk: r.cust, gsi1sk: 'ORDER#' + pad(r.id) };
    if (kind === 'sub') return { pk: 'SUB', sk: r.email };
    const sk = `${pad(r.at, 15)}#${pad(r.id)}#${r.kind}#${Math.random().toString(36).slice(2, 8)}`;
    return { pk: 'MSG', sk, gsi1pk: r.cust, gsi1sk: 'MSG#' + sk };
  };

  return {
    async listProducts() { return (await queryAll('PRODUCT')).map(strip); },
    async getOrder(id: number) {
      const r = await doc.send(new GetCommand({ TableName: tableName, Key: { pk: 'ORDER', sk: pad(id) } }));
      return r.Item ? strip(r.Item) : null;
    },
    async listOrders() { return (await queryAll('ORDER')).map(strip); },
    async listForCustomer(cust: string) {
      const [orders, msgs] = await Promise.all([
        queryAll(cust, 'byCustomer', { prefix: 'ORDER#' }),
        queryAll(cust, 'byCustomer', { prefix: 'MSG#' }),
      ]);
      return { orders: orders.map(strip), msgs: msgs.map(strip) };
    },
    async listSubs() { return (await queryAll('SUB')).map(i => i.sk as string); },

    /* A new, never-reused order number. Starts at 1001. */
    async allocId() {
      const r = await doc.send(new UpdateCommand({
        TableName: tableName,
        Key: { pk: 'META', sk: 'orderCounter' },
        UpdateExpression: 'SET #n = if_not_exists(#n, :start) + :one',
        ExpressionAttributeNames: { '#n': 'n' },
        ExpressionAttributeValues: { ':start': 1000, ':one': 1 },
        ReturnValues: 'UPDATED_NEW',
      }));
      return Number(r.Attributes!.n);
    },

    /* All of these writes happen together or not at all. A record that changed since it was read makes the whole batch fail. */
    async write(ops: Rec[]) {
      if (!ops.length) return;
      if (ops.length > 100) throw new Error('Too many changes in one action');
      const TransactItems = ops.map(op => {
        const keys = keysFor(op.kind, op.record);
        if (op.type === 'delete') return { Delete: { TableName: tableName, Key: { pk: keys.pk, sk: keys.sk } } };
        const Item: Rec = { ...op.record, ...keys };
        if (op.kind === 'sub') Item.at = Date.now();
        if (op.kind === 'product' || op.kind === 'order') Item.v = (op.expectV || 0) + 1;
        const Put: Rec = { TableName: tableName, Item };
        if (op.kind === 'product' || op.kind === 'order' || op.kind === 'sub') {
          if (op.expectV === null) Put.ConditionExpression = 'attribute_not_exists(pk)';
          else {
            Put.ConditionExpression = '#v = :v';
            Put.ExpressionAttributeNames = { '#v': 'v' };
            Put.ExpressionAttributeValues = { ':v': op.expectV };
          }
        }
        return { Put } as any;
      });
      try {
        await doc.send(new TransactWriteCommand({ TransactItems }));
      } catch (e: any) {
        if (e?.name === 'TransactionCanceledException') {
          const reasons: Rec[] = e.CancellationReasons || [];
          if (reasons.some(r => r?.Code === 'ConditionalCheckFailed' || r?.Code === 'TransactionConflict')) throw new ConflictError();
        }
        throw e;
      }
    },
  };
}
