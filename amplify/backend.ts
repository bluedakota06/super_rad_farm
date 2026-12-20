import { defineBackend } from '@aws-amplify/backend';
import { RemovalPolicy } from 'aws-cdk-lib';
import { AttributeType, BillingMode, ProjectionType, Table } from 'aws-cdk-lib/aws-dynamodb';
import { Function as LambdaFunction } from 'aws-cdk-lib/aws-lambda';
import { auth } from './auth/resource';
import { data } from './data/resource';
import { api } from './functions/api/resource';
import { storage } from './storage/resource';

const backend = defineBackend({ auth, data, storage, api });

/* The database. One table for products, orders, messages and the mailing list (see functions/api/dynamo.ts).
   RETAIN keeps the data even if the stack is deleted; turn on point-in-time recovery so mistakes can be undone. */
const table = new Table(backend.api.stack, 'FarmTable', {
  partitionKey: { name: 'pk', type: AttributeType.STRING },
  sortKey: { name: 'sk', type: AttributeType.STRING },
  billingMode: BillingMode.PAY_PER_REQUEST,
  pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
  removalPolicy: RemovalPolicy.RETAIN,
});
table.addGlobalSecondaryIndex({
  indexName: 'byCustomer',
  partitionKey: { name: 'gsi1pk', type: AttributeType.STRING },
  sortKey: { name: 'gsi1sk', type: AttributeType.STRING },
  projectionType: ProjectionType.ALL,
});

const lambda = backend.api.resources.lambda as LambdaFunction;
lambda.addEnvironment('TABLE_NAME', table.tableName);
table.grantReadWriteData(lambda);

/* Only you can create farmer accounts (in the Cognito console). Nobody can sign themselves up. */
backend.auth.resources.cfnResources.cfnUserPool.adminCreateUserConfig = { allowAdminCreateUserOnly: true };
