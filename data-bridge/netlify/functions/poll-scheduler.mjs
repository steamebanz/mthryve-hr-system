import { getStore } from '@netlify/blobs';
import { createEngine } from './lib/engine.js';
import { cleanupExpiredSessions } from './lib/server-auth.js';

export const config = { schedule: '*/15 * * * *' };
const STORE_NAME = 'mthryve-data-bridge-inbound-v1';

export default async function pollScheduler(request) {
  let event;
  try { event = await request.json(); }
  catch {
    return new Response(JSON.stringify({ error: 'Scheduled event payload is invalid.', code: 'INVALID_SCHEDULE_EVENT' }), {
      status: 400,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
    });
  }
  if (!event || typeof event.next_run !== 'string' || !Number.isFinite(Date.parse(event.next_run))) {
    return new Response(JSON.stringify({ error: 'Scheduled event payload is invalid.', code: 'INVALID_SCHEDULE_EVENT' }), {
      status: 400,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
    });
  }
  try {
    const store = getStore(STORE_NAME);
    let sessionCleanup;
    try {
      sessionCleanup = await cleanupExpiredSessions(store);
      if (sessionCleanup.failed) console.error(JSON.stringify({
        event: 'data_bridge_session_cleanup_failed', failed: sessionCleanup.failed
      }));
    } catch {
      console.error(JSON.stringify({ event: 'data_bridge_session_cleanup_failed' }));
      sessionCleanup = { failed: true };
    }
    const engine = createEngine({ env: process.env, store, fetch, log: console.error });
    const result = await engine.runScheduledPolls(event.next_run);
    return new Response(JSON.stringify({ ...result, sessionCleanup }), {
      status: 200,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
    });
  } catch (error) {
    console.error(JSON.stringify({
      event: 'data_bridge_poll_scheduler_failed',
      errorName: error?.name || 'Error',
      code: /^[A-Z0-9_]{2,40}$/.test(error?.code || '') ? error.code : undefined
    }));
    return new Response(JSON.stringify({
      error: 'Scheduled reconciliation failed. Existing staged data was preserved and the next schedule can retry.',
      code: 'SCHEDULE_FAILED'
    }), {
      status: 503,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
    });
  }
}
