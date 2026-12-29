'use strict';

const { createHandler, logFailure } = require('./sheets-service');

const STORE_NAME = 'mthryve-sheets';

async function toEvent(request) {
  const url = new URL(request.url);
  return {
    httpMethod: request.method,
    headers: Object.fromEntries(request.headers),
    queryStringParameters: Object.fromEntries(url.searchParams),
    body: request.method === 'GET' || request.method === 'HEAD' ? null : await request.text()
  };
}

function toResponse(result) {
  return new Response(result.body ? result.body : null, { status: result.statusCode, headers: result.headers });
}

// Functions v2 receive the full Netlify Blobs context (including the uncached edge URL that
// strongly consistent reads require). The legacy Lambda-compatible connectLambda() context omits it.
function createFunction({ env, getStore, OAuth2Client, fetch: fetcher, log }) {
  return async request => {
    try {
      const handler = createHandler({
        env, fetch: fetcher, log,
        store: getStore(STORE_NAME),
        google: {
          client(config, refreshToken) {
            const client = new OAuth2Client(config.clientId, config.clientSecret, config.redirect);
            if (refreshToken) client.setCredentials({ refresh_token: refreshToken });
            return client;
          }
        }
      });
      return toResponse(await handler(await toEvent(request)));
    } catch (error) {
      logFailure(log, error, { stage: 'initialization' });
      return toResponse({ statusCode: 503, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
        body: JSON.stringify({ error: 'Google Sheets storage is unavailable or not configured.' }) });
    }
  };
}

module.exports = { createFunction, toEvent, toResponse, STORE_NAME };
