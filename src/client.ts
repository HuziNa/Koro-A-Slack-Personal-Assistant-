import { Connection, Client } from '@temporalio/client';
import { helloWorldWorkflow } from './workflows/hello.js';
import { env } from './config/env.js';

export async function getTemporalClient() {
  const connection = await Connection.connect({ address: env.TEMPORAL_ADDRESS });
  return new Client({ connection });
}
