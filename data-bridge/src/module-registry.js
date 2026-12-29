import { getModuleFields, normalizeModuleRow } from './module-review-profile.js';

function createReviewOnlyAdapter(moduleId) {
  return Object.freeze({
    status: 'review-validation-ready',
    verified: false,
    submissionEnabled: false,
    normalize({ headers, row, fields, corrections } = {}) {
      return normalizeModuleRow(moduleId, headers || [], row || [], fields || {}, corrections || {});
    }
  });
}

const moduleDefinitions = [
  ['ojt-information', 'OJT Information', 'OJT field validation; destination import contract still requires verification'],
  ['ojt-masterlist', 'OJT Masterlist', 'Review profile from existing OJT masterlist frontend fields'],
  ['current-manpower', 'Current Manpower', 'Review profile from existing manpower frontend fields'],
  ['ats-recruitment', 'ATS / Recruitment', 'Review profile from existing applicant and ATS frontend fields'],
  ['employee-personnel', 'Employee Information / Personnel', 'Review profile from existing personnel and profile frontend fields'],
  ['contracts', 'Contracts', 'Review profile from existing contracts frontend fields'],
  ['certificates', 'Certificates', 'Review profile from existing certificate frontend fields'],
  ['finance', 'Finance', 'Review profile from existing finance frontend fields'],
  ['time-tracking', 'Time Tracking', 'Review profile from existing attendance and report frontend fields'],
  ['footprints', 'Footprints', 'Review profile only; official audit-log imports remain blocked'],
  ['request-hub', 'Request Hub', 'Review profile from existing request frontend fields'],
  ['event-calendar', 'Event Calendar', 'Review profile from existing event frontend fields'],
  ['announcements', 'Announcements', 'Review profile from existing announcement frontend fields']
];

export const moduleRegistry = Object.freeze(moduleDefinitions.map(([id, name, description]) =>
  Object.freeze({
    id,
    name,
    description,
    fields: getModuleFields(id),
    adapter: createReviewOnlyAdapter(id)
  })
));

export function getModule(moduleId) {
  return moduleRegistry.find(item => item.id === moduleId) ?? null;
}
