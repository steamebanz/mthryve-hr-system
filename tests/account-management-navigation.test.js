const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const appSource = fs.readFileSync(path.join(root, 'frontend only', 'app.js'), 'utf8');
const modulesSource = fs.readFileSync(path.join(root, 'modules.js'), 'utf8');
const entrySource = fs.readFileSync(path.join(root, 'frontend-only', 'index.html'), 'utf8');
const productionStyles = fs.readFileSync(path.join(root, 'frontend only', 'styles.css'), 'utf8');

test('Management navigation renders Account Management inside the production app', () => {
  assert.match(appSource, /const management = \[\s*\["hr","HR & Admin","♙"\],\s*\["account-management","Account Management","♙"\]/);
  assert.doesNotMatch(appSource, /location\.href\s*=\s*"\.\.\/index\.html#\/hr-admin"/);
  assert.match(appSource, /state\.page === "account-management"[\s\S]*?id="tab-hr-content"[\s\S]*?window\.MTHR\.renderAccountManagement\(accountHost\)/);
  assert.match(entrySource, /<script src="\.\.\/modules\.js"><\/script>/);
  assert.match(entrySource, /href="\.\.\/frontend only\/styles\.css"/);
  assert.match(entrySource, /cdn\.tailwindcss\.com/);
  assert.match(productionStyles, /#tab-hr-content\.account-management-page \.account-edit-button/);
  assert.match(productionStyles, /#tab-hr-content\.account-management-page \.account-management-overlay/);
  assert.match(productionStyles, /#tab-hr-content\.account-management-page \.account-edit-dialog/);
  assert.match(productionStyles, /account-edit-button,\s*#tab-hr-content\.account-management-page \.account-edit-save \{[^}]*background:var\(--green-800\);[^}]*color:#fff;/);
  assert.match(productionStyles, /account-edit-button:hover,[\s\S]*?account-edit-save:hover/);
  assert.match(productionStyles, /account-edit-button:focus-visible,[\s\S]*?outline:3px solid var\(--green-600\)/);
  assert.match(productionStyles, /account-management-overlay \{[^}]*background:rgba\(2,10,6,\.68\)/);
  assert.match(productionStyles, /account-edit-dialog \{[^}]*background:#fff;[^}]*border:[^;]+;[^}]*box-shadow:/);
  assert.match(productionStyles, /account-edit-form label \{[^}]*color:#34443a/);
  assert.match(productionStyles, /account-edit-form input,[\s\S]*?color:#17231d;[\s\S]*?background:#fff/);
  assert.match(productionStyles, /account-edit-cancel \{[^}]*color:var\(--green-900\);[^}]*background:#fff/);
});

test('Account Management renderer is Management-only and reuses the existing operations', () => {
  assert.match(appSource, /state\.page === "account-management" && state\.role !== "management"/);
  assert.match(modulesSource, /async function renderAccountManagement\(host\)[\s\S]*?if\(!accountManager\(\)\)[\s\S]*?return liveMasterlist\(host,''\)/);
  assert.match(modulesSource, /async function hrUI\(\)[\s\S]*?providerName\(\)!=='demo'\)return liveMasterlist\(b,''/);
  assert.match(modulesSource, /window\.MTDataService\.accountManagement\(/);
  assert.match(modulesSource, /window\.MTHR=\{render:hrUI,renderAccountManagement\}/);
});

test('HR & Admin continues to retain the Personnel Management page route', () => {
  assert.match(appSource, /const renderers = \{[\s\S]*?hr:hrAdmin/);
  assert.match(appSource, /if \(state\.role === "hr_admin" \|\| state\.role === "management"\) return hrAdminPersonnel\(\)/);
});
