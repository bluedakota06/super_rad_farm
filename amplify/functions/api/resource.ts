import { defineFunction } from '@aws-amplify/backend';

/* The one Lambda behind the app: it answers "sync" (what the screens show) and "act" (everything a person can do). */
export const api = defineFunction({
  name: 'farm-api',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 20,
  memoryMB: 512,
  // Put it in the same stack as the data API so it can own the DynamoDB table (avoids a circular dependency).
  resourceGroupName: 'data',
});
