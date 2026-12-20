import { defineAuth } from '@aws-amplify/backend';

/* Only the farmer signs in. Customers do not need an account.
   People in the "farmer" group get the Orders, My harvest and Post harvest screens (see README, "Create the farmer login"). */
export const auth = defineAuth({
  loginWith: { email: true },
  groups: ['farmer'],
});
