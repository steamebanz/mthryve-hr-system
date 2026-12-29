const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const appSource = fs.readFileSync(path.join(root, 'frontend only', 'app.js'), 'utf8');
const accessSource = fs.readFileSync(path.join(root, 'mt-access-control.js'), 'utf8');
const modulesSource = fs.readFileSync(path.join(root, 'modules.js'), 'utf8');

test('Management has a separate route to the existing Account Management workspace', () => {
  assert.match(appSource, /const management = \[\s*\["hr","HR & Admin","♙"\],\s*\["account-management","Account Management","♙"\]/);
  assert.match(appSource, /button\.dataset\.page === "account-management"[\s\S]*?window\.location\.href = "\.\.\/index\.html#\/hr-admin"/);
  assert.match(accessSource, /hr: '#\/hr-admin'/);
  assert.match(accessSource, /if \(id === 'hr'\) \{\s*if \(window\.MTHR && typeof window\.MTHR\.render === 'function'\) window\.MTHR\.render\(\)/);
  assert.match(modulesSource, /async function hrUI\(\)[\s\S]*?providerName\(\)!=='demo'\)return liveMasterlist\(b,''/);
});

test('HR & Admin continues to retain the Personnel Management page route', () => {
  assert.match(appSource, /const renderers = \{[\s\S]*?hr:hrAdmin/);
  assert.match(appSource, /if \(state\.role === "hr_admin" \|\| state\.role === "management"\) return hrAdminPersonnel\(\)/);
});
