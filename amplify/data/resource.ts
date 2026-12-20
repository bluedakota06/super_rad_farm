import { a, defineData, type ClientSchema } from '@aws-amplify/backend';
import { api } from '../functions/api/resource';

/* Two operations, both handled by the farm-api Lambda:
     sync  reads what the screens show (the farmer sees everything, a customer sees only their own orders)
     act   does something (place an order, confirm it, post harvest, ...) after the server has checked the rules
   Visitors who have not signed in ("guest") may call both. The Lambda decides what each caller is allowed to do:
   farmer actions need the "farmer" group, customer actions need the customer's private token. */
const schema = a.schema({
  sync: a
    .query()
    .arguments({ scope: a.string().required(), token: a.string() })
    .returns(a.json())
    .authorization(allow => [allow.guest(), allow.authenticated()])
    .handler(a.handler.function(api)),

  act: a
    .mutation()
    .arguments({ action: a.string().required(), payload: a.json(), token: a.string() })
    .returns(a.json())
    .authorization(allow => [allow.guest(), allow.authenticated()])
    .handler(a.handler.function(api)),
});

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: { defaultAuthorizationMode: 'userPool' },
});
