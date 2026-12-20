import { defineStorage } from '@aws-amplify/backend';

/* Product photos. Anyone can look at them (they are on the public catalog); only the farmer can add or delete. */
export const storage = defineStorage({
  name: 'farmPhotos',
  access: allow => ({
    'product-photos/*': [
      allow.guest.to(['read']),
      allow.authenticated.to(['read']),
      allow.groups(['farmer']).to(['read', 'write', 'delete']),
    ],
  }),
});
