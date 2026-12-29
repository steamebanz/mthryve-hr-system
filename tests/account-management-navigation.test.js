const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const appSource = fs.readFileSync(path.join(root, 'frontend only', 'app.js'), 'utf8');
const modulesSource = fs.readFileSync(path.join(root, 'modules.js'), 'utf8');
const entrySource = fs.readFileSync(path.join(root, 'frontend-only', 'index.html'), 'utf8');
const productionStyles = fs.readFileSync(path.join(root, 'frontend only', 'styles.css'), 'utf8');
const personnelSource = fs.readFileSync(path.join(root, 'mt-personnel-management.js'), 'utf8');
const authSource = fs.readFileSync(path.join(root, 'mt-auth.js'), 'utf8');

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

test('production routes load the persistent Profile and role-scoped Personnel Management renderer', () => {
  assert.match(entrySource, /<script src="\.\.\/mt-profile-records\.js"><\/script>/);
  assert.match(entrySource, /<script src="\.\.\/mt-personnel-management\.js"><\/script>/);
  assert.match(appSource, /if \(productionMode\) \{\s*const user = window\.MTAuth && window\.MTAuth\.getUser\(\);[\s\S]*?renderDetails\(details, user\.id\)/);
  assert.match(appSource, /production-personnel-management[\s\S]*?MTPersonnelManagement\.render\(mount\)/);
  assert.match(appSource, /production-hr-intern-personnel[\s\S]*?MTPersonnelManagement\.render\(mount\)/);
  assert.match(appSource, /production-manpower-personnel[\s\S]*?MTPersonnelManagement\.render\(mount\)/);
  assert.match(personnelSource, /action:\s*'update-personnel-profile'/);
  assert.match(personnelSource, /function canEdit\(user, profile\)/);
  assert.match(appSource, /MTDataService\.select\("personnel"[\s\S]*?profile_id[\s\S]*?details\.full_name/);
  assert.match(authSource, /var fullName = profile\.full_name \|\| profile\.fullName \|\| '';/);
  assert.doesNotMatch(authSource, /var fullName = profile\.full_name \|\| profile\.fullName \|\| authUser\.email/);
});

test('Create actions have high-contrast normal, hover, focus, disabled, and responsive styles', () => {
  assert.match(modulesSource, /id="createAccountButton" class="'\+BT\+' create-action"/);
  assert.match(modulesSource, /type="submit" class="\$\{BT\} create-action">Create account/);
  assert.match(appSource, /id="hr-admin-add-applicant">Add Applicant/);
  assert.match(appSource, /class="primary create-action">Create Applicant/);
  assert.match(productionStyles, /button\.create-action \{[^}]*background:var\(--green-800\);[^}]*color:#fff;/);
  assert.match(productionStyles, /button\.create-action:hover:not\(:disabled\)/);
  assert.match(productionStyles, /button\.create-action:focus-visible \{[^}]*outline:3px solid/);
  assert.match(productionStyles, /button\.create-action:disabled \{[^}]*background:#53645b;[^}]*color:#fff;[^}]*opacity:1/);
  assert.match(productionStyles, /button\.create-action \{[^}]*min-height:40px/);
  assert.match(productionStyles, /\.modal \{[^}]*max-height:86vh;[^}]*max-height:min\(86vh,calc\(100dvh - 24px\)\);[^}]*overflow:auto;/);
  assert.match(productionStyles, /\.modal-actions \{[^}]*flex-wrap:wrap/);
});
