import { OJT_FIELDS, normalizeOjtRow, validateMapping } from './ojt-profile.js';

const observedFields = {
  'ojt-masterlist': [
    ['name', 'Name'], ['email_address', 'Email'], ['university', 'University'],
    ['course_taking', 'Course'], ['year_level', 'Year Level'], ['profile_id', 'Linked Profile ID'],
    ['application_id', 'Application ID'], ['status', 'Status'], ['required_hours', 'Required Hours'],
    ['rendering_hours', 'Rendering Hours']
  ],
  'current-manpower': [
    ['position', 'Position'], ['department_id', 'Department ID'], ['headcount', 'Headcount'],
    ['status', 'Status'], ['approval_status', 'Approval Status']
  ],
  'ats-recruitment': [
    ['full_name', 'Applicant Full Name'], ['email', 'Applicant Email'],
    ['phone', 'Applicant Phone'], ['applicant_id', 'Applicant ID'], ['requisition_id', 'Requisition ID'],
    ['stage', 'Application Stage']
  ],
  'employee-personnel': [
    ['full_name', 'Full Name'], ['email', 'Email'], ['role', 'Role'], ['position', 'Position'],
    ['personnel_type', 'Personnel Type'], ['department_id', 'Department ID'], ['status', 'Status'], ['details', 'Details']
  ],
  contracts: [
    ['profile_id', 'Linked Profile ID'], ['contract_type', 'Contract Type'], ['title', 'Title'],
    ['status', 'Status'], ['starts_on', 'Start Date'], ['ends_on', 'End Date'], ['summary', 'Summary']
  ],
  certificates: [
    ['profile_id', 'Linked Profile ID'], ['certificate_type', 'Certificate Type'], ['status', 'Status'],
    ['certificate_number', 'Certificate Number'], ['issued_at', 'Issued At'], ['note', 'Note']
  ],
  finance: [
    ['profile_id', 'Linked Profile ID'], ['period_start', 'Period Start'], ['period_end', 'Period End'],
    ['description', 'Description'], ['amount', 'Amount'], ['currency', 'Currency']
  ],
  'time-tracking': [
    ['user_id', 'User ID'], ['attendance_date', 'Attendance Date'], ['time_in', 'Time In'],
    ['time_out', 'Time Out'], ['rendered_hours', 'Rendered Hours'], ['report_date', 'Report Date'],
    ['report_type', 'Report Type'], ['body', 'Report Body']
  ],
  footprints: [
    ['actor_id', 'Footprint Actor ID'], ['action', 'Footprint Action'], ['entity_type', 'Footprint Entity Type'],
    ['entity_id', 'Footprint Entity ID'], ['metadata', 'Footprint Metadata']
  ],
  'request-hub': [
    ['request_type', 'Request Type'], ['subject', 'Subject'], ['details', 'Request Details']
  ],
  'event-calendar': [
    ['title', 'Title'], ['description', 'Description'], ['starts_at', 'Start Time'],
    ['ends_at', 'End Time'], ['visibility', 'Visibility']
  ],
  announcements: [
    ['title', 'Title'], ['body', 'Announcement Body'], ['audience', 'Audience'], ['published_at', 'Publication Time']
  ]
};

const fieldsByModule = new Map([
  ['ojt-information', OJT_FIELDS],
  ...Object.entries(observedFields).map(([moduleId, fields]) => [
    moduleId,
    Object.freeze(fields.map(([id, label]) => Object.freeze({
      id,
      label,
      type: 'text',
      required: null,
      clientPayload: false,
      evidence: 'Observed in existing frontend reads or writes; destination schema and requiredness are unverified.'
    })))
  ])
]);

export function getModuleFields(moduleId) {
  return fieldsByModule.get(moduleId) || [];
}

export function normalizeModuleRow(moduleId, headers, row, fields = {}, corrections = {}) {
  if (moduleId === 'ojt-information') {
    const result = normalizeOjtRow(headers, row, fields, corrections);
    return { ...result, ok: result.errors.length === 0, value: result.values };
  }

  const moduleFields = getModuleFields(moduleId);
  if (!moduleFields.length) {
    return { values: {}, errors: [{ field: null, code: 'module_unverified', message: 'No module review profile is registered.' }], ok: false };
  }

  const values = {};
  const errors = [];
  const hasMappedField = moduleFields.some(field => Object.prototype.hasOwnProperty.call(fields, field.id));
  const hasCorrectedField = moduleFields.some(field => Object.prototype.hasOwnProperty.call(corrections, field.id));
  if (!hasMappedField && !hasCorrectedField) {
    errors.push({ field: null, code: 'mapping_required', message: 'Map at least one module review field or correct a field before review.' });
  }
  for (const field of moduleFields) {
    const mapping = fields[field.id];
    let raw = null;
    if (mapping) {
      if (!Number.isInteger(mapping.sourceIndex) || mapping.sourceIndex < 0 || mapping.sourceIndex >= headers.length) {
        errors.push({ field: field.id, code: 'invalid_mapping', message: 'The selected source column is no longer available.' });
        continue;
      }
      raw = row[mapping.sourceIndex] ?? '';
    }
    if (Object.prototype.hasOwnProperty.call(corrections, field.id)) raw = corrections[field.id];
    values[field.id] = raw === null || raw === undefined || String(raw).trim() === '' ? null : String(raw).trim();
  }
  return { values, errors, ok: errors.length === 0, value: values };
}

export function validateModuleMapping(moduleId, fields, headerCount) {
  if (moduleId === 'ojt-information') return validateMapping(fields, headerCount);
  const knownFields = new Set(getModuleFields(moduleId).map(field => field.id));
  const errors = [];
  for (const [fieldId, mapping] of Object.entries(fields || {})) {
    if (!knownFields.has(fieldId)) {
      errors.push({ field: fieldId, message: 'Field is not part of this module review profile.' });
      continue;
    }
    if (!mapping || !Number.isInteger(mapping.sourceIndex) || mapping.sourceIndex < 0 || mapping.sourceIndex >= headerCount) {
      errors.push({ field: fieldId, message: 'Choose a valid source column.' });
      continue;
    }
    if (mapping.transform && mapping.transform !== 'trim') errors.push({ field: fieldId, message: 'Only whitespace trimming is supported for this review field.' });
  }
  if (!Object.keys(fields || {}).length) errors.push({ field: null, message: 'Map at least one observed field before saving.' });
  return errors;
}

export function getModuleField(moduleId, fieldId) {
  return getModuleFields(moduleId).find(field => field.id === fieldId) || null;
}
