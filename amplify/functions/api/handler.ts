import type { AppSyncResolverHandler } from 'aws-lambda';
import { createApi } from '../../../src/shared/api';
import { createDynamoDb } from './dynamo';

let api: ReturnType<typeof createApi> | undefined;
const getApi = () => (api ??= createApi(createDynamoDb(process.env.TABLE_NAME as string)));

/* AppSync passes JSON arguments as text. */
const parse = (v: unknown) => {
  if (typeof v !== 'string') return v ?? {};
  try { return JSON.parse(v); } catch { return {}; }
};

export const handler: AppSyncResolverHandler<any, string> = async event => {
  const field = event.info.fieldName;
  const args = event.arguments ?? {};
  // AppSync fills in `groups` for signed-in users. Guests have no groups.
  const groups = (event.identity as { groups?: string[] | null } | null)?.groups;
  const isFarmer = Array.isArray(groups) && groups.includes('farmer');
  try {
    if (field === 'sync') return JSON.stringify(await getApi().sync({ scope: args.scope, token: args.token, isFarmer }));
    if (field === 'act') return JSON.stringify(await getApi().act({ action: args.action, payload: parse(args.payload), token: args.token, isFarmer }));
    return JSON.stringify({ ok: false, code: 'invalid' });
  } catch (e) {
    console.error('farm-api error', field, e);
    return JSON.stringify({ ok: false, code: 'error' });
  }
};
