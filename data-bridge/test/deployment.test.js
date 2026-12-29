import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const bridgeRoot = new URL('../', import.meta.url);
const repositoryRoot = new URL('../../', import.meta.url);

async function readBridge(path) {
  return readFile(new URL(path, bridgeRoot), 'utf8');
}

test('Netlify deployment routes inbound API requests to isolated v2 functions and one Blobs store', async () => {
  const [netlify, inbound, scheduler, packageJson] = await Promise.all([
    readBridge('netlify.toml'),
    readBridge('netlify/functions/inbound.mjs'),
    readBridge('netlify/functions/poll-scheduler.mjs'),
    readBridge('package.json')
  ]);
  assert.match(netlify, /publish = "\."/);
  assert.match(netlify, /functions = "netlify\/functions"/);
  assert.match(netlify, /from = "\/api\/inbound\/\*"/);
  assert.match(netlify, /to = "\/\.netlify\/functions\/inbound\/:splat"/);
  assert.match(inbound, /export default async function inbound\(request\)/);
  assert.match(scheduler, /export const config = \{ schedule: '\*\/15 \* \* \* \*' \}/);
  assert.match(inbound, /getStore\(STORE_NAME\)/);
  assert.match(scheduler, /getStore\(STORE_NAME\)/);
  assert.match(scheduler, /await cleanupExpiredSessions\(store\)/);
  assert.match(inbound, /mthryve-data-bridge-inbound-v1/);
  assert.match(scheduler, /mthryve-data-bridge-inbound-v1/);
  assert.match(packageJson, /"@netlify\/blobs": "10\.7\.13"/);
});

test('deployment documentation includes the required server-side environment configuration', async () => {
  const [readme, architecture] = await Promise.all([
    readBridge('README.md'),
    readBridge('ARCHITECTURE.md')
  ]);
  for (const name of [
    'APP_URL',
    'SUPABASE_URL',
    'SUPABASE_ANON_KEY',
    'INBOUND_GOOGLE_CLIENT_ID',
    'INBOUND_GOOGLE_CLIENT_SECRET',
    'INBOUND_GOOGLE_REDIRECT_URI',
    'INBOUND_TOKEN_ENCRYPTION_KEY'
  ]) {
    assert.ok(readme.includes(name), `README must document ${name}`);
  }
  assert.match(readme, /separate Netlify site/i);
  assert.match(readme, /Blobs/i);
  assert.match(readme, /HttpOnly/i);
  assert.match(architecture, /getStore/);
});

test('live authentication does not persist Supabase tokens in browser storage', async () => {
  const [liveApp, serverAuth] = await Promise.all([
    readBridge('src/live-app.js'),
    readBridge('netlify/functions/lib/server-auth.js')
  ]);
  assert.doesNotMatch(liveApp, /sessionStorage\.setItem\(LEGACY_SESSION_KEY/);
  assert.doesNotMatch(liveApp, /accessToken|refreshToken/);
  assert.match(liveApp, /credentials: 'same-origin'/);
  assert.match(serverAuth, /HttpOnly; SameSite=Strict/);
  assert.match(serverAuth, /encryptSecret\(result\.access_token/);
  assert.doesNotMatch(serverAuth, /refresh_token/);
});

test('existing outbound Sheets integration remains registered and separate from inbound routing', async () => {
  const [dataService, cloud, bridgeNetlify] = await Promise.all([
    readFile(new URL('mt-data-service.js', repositoryRoot), 'utf8'),
    readFile(new URL('cloud.js', repositoryRoot), 'utf8'),
    readBridge('netlify.toml')
  ]);
  assert.match(dataService, /sheetsIntegration:\s*async function\s*\(payload\)/);
  assert.match(dataService, /\/\.netlify\/functions\/sheets/);
  assert.match(cloud, /MTDataService\.registerClient\(sb\)/);
  assert.doesNotMatch(bridgeNetlify, /\/\.netlify\/functions\/sheets/);
});
