import { getStore } from '@netlify/blobs';
import { createEngine } from './lib/engine.js';

const STORE_NAME = 'mthryve-data-bridge-inbound-v1';

export default async function inbound(request) {
  try {
    const store = getStore(STORE_NAME);
    const engine = createEngine({ env: process.env, store, fetch, log: console.error });
    return await engine.handle(request);
  } catch (error) {
    console.error(JSON.stringify({
      event: 'data_bridge_initialization_failed',
      errorName: error?.name || 'Error',
      code: /^[A-Z0-9_]{2,40}$/.test(error?.code || '') ? error.code : undefined
    }));
    return new Response(JSON.stringify({
      error: 'Inbound storage or server configuration is unavailable. No migration operation was completed.',
      code: 'INBOUND_UNAVAILABLE'
    }), {
      status: 503,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
        'referrer-policy': 'no-referrer',
        'x-content-type-options': 'nosniff'
      }
    });
  }
}
