export const OJT_FIELDS = Object.freeze([
  { id: 'full_name', label: 'Full Name', type: 'text', required: true, clientPayload: true },
  { id: 'email', label: 'Email', type: 'email', required: true, clientPayload: true },
  { id: 'current_address', label: 'Current Address', type: 'text', required: false, clientPayload: true },
  { id: 'phone_number', label: 'Phone Number', type: 'phone', required: false, clientPayload: true },
  { id: 'school', label: 'School', type: 'text', required: true, clientPayload: true },
  { id: 'course', label: 'Course Taking', type: 'text', required: true, clientPayload: true },
  { id: 'year_level', label: 'Year Level', type: 'text', required: false, clientPayload: true },
  { id: 'department_id', label: 'Verified Department ID', type: 'department', required: true, clientPayload: true },
  { id: 'date_applied', label: 'Application Date', type: 'date', required: false, clientPayload: true },
  { id: 'target_date', label: 'Target Date', type: 'date', required: false, clientPayload: true },
  { id: 'expected_start_date', label: 'Expected Start Date', type: 'date', required: false, clientPayload: true },
  { id: 'expected_end_date', label: 'Expected End Date', type: 'date', required: false, clientPayload: true },
  { id: 'required_hours', label: 'Required Hours', type: 'number', required: false, clientPayload: true },
  { id: 'school_requirements', label: 'School Requirements', type: 'text', required: false, clientPayload: true },
  { id: 'department_name', label: 'Department Name (review only)', type: 'text', required: false, clientPayload: false },
  { id: 'source_status', label: 'Source Status (review only)', type: 'text', required: false, clientPayload: false },
  { id: 'resume_link', label: 'Resume Link (review only)', type: 'text', required: false, clientPayload: false },
  { id: 'training_setup', label: 'Training Setup (review only)', type: 'text', required: false, clientPayload: false },
  { id: 'how_learned_internship', label: 'How Learned Internship (review only)', type: 'text', required: false, clientPayload: false },
  { id: 'onsite_readiness', label: 'Onsite Readiness (review only)', type: 'text', required: false, clientPayload: false },
  { id: 'transportation_information', label: 'Transportation / Travel (review only)', type: 'text', required: false, clientPayload: false },
  { id: 'screening_date', label: 'Screening Date (review only)', type: 'date', required: false, clientPayload: false },
  { id: 'screening_time', label: 'Screening Time (review only)', type: 'text', required: false, clientPayload: false }
]);

const FIELD_BY_ID = new Map(OJT_FIELDS.map(field => [field.id, field]));
const TRANSFORMS = new Set(['trim', 'email-lowercase', 'phone-text', 'strict-date', 'strict-number', 'department-id']);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function strictDate(value) {
  const text = String(value).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2}))?$/.exec(text);
  if (!match) return { ok: false };
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return { ok: false };
  return { ok: true, value: `${match[1]}-${match[2]}-${match[3]}` };
}

function strictPhone(value) {
  const text = String(value).trim();
  if (!text) return { ok: true, value: null };
  const compact = text.replace(/[\s().-]/g, '');
  if (!/^\+?\d{5,20}$/.test(compact)) return { ok: false };
  return { ok: true, value: compact };
}

function transformValue(type, raw, transform) {
  const text = raw === null || raw === undefined ? '' : String(raw);
  if (transform && !TRANSFORMS.has(transform)) return { ok: false, message: 'Unsupported transformation.' };
  if (type === 'email') {
    const value = text.trim().toLowerCase();
    return !value ? { ok: true, value: null } : EMAIL_PATTERN.test(value) ? { ok: true, value } : { ok: false, message: 'Enter a valid email address.' };
  }
  if (type === 'phone') return strictPhone(text);
  if (type === 'date') return !text.trim() ? { ok: true, value: null } : strictDate(text);
  if (type === 'number') {
    const value = text.trim();
    if (!value) return { ok: true, value: null };
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) return { ok: false, message: 'Enter a plain number; grouped or ambiguous number formats are not accepted.' };
    const number = Number(value);
    return Number.isFinite(number) ? { ok: true, value: number } : { ok: false, message: 'Enter a finite number.' };
  }
  if (type === 'department') {
    const value = text.trim();
    if (!value) return { ok: true, value: null };
    return UUID_PATTERN.test(value) ? { ok: true, value } : { ok: false, message: 'Select a verified MThryve department; a source department name is not an identifier.' };
  }
  return { ok: true, value: text.trim() || null };
}

export function normalizeOjtRow(headers, row, fields = {}, corrections = {}) {
  const safeHeaders = Array.isArray(headers) ? headers : [];
  const safeRow = Array.isArray(row) ? row : [];
  const values = {};
  const errors = [];
  for (const field of OJT_FIELDS) {
    const mapping = fields[field.id];
    let raw = null;
    if (mapping) {
      if (!Number.isInteger(mapping.sourceIndex) || mapping.sourceIndex < 0 || mapping.sourceIndex >= safeHeaders.length) {
        errors.push({ field: field.id, code: 'invalid_mapping', message: 'The selected source column is no longer available.' });
        continue;
      }
      raw = safeRow[mapping.sourceIndex] ?? '';
    }
    if (Object.prototype.hasOwnProperty.call(corrections, field.id)) raw = corrections[field.id];
    if (!mapping && !Object.prototype.hasOwnProperty.call(corrections, field.id)) {
      values[field.id] = null;
      if (field.required) errors.push({ field: field.id, code: 'required_mapping', message: `${field.label} must be mapped or corrected.` });
      continue;
    }
    const converted = transformValue(field.type, raw, mapping?.transform);
    if (!converted.ok) {
      errors.push({
        field: field.id,
        code: field.type === 'date' ? 'invalid_date' : field.type === 'email' ? 'invalid_email' : field.type === 'number' ? 'invalid_number' : 'invalid_value',
        message: converted.message || (field.type === 'date' ? 'Use an unambiguous ISO date (YYYY-MM-DD) or ISO timestamp.' : `Enter a valid ${field.label.toLowerCase()}.`)
      });
      values[field.id] = raw;
      continue;
    }
    values[field.id] = converted.value;
    if (field.required && (converted.value === null || converted.value === '')) {
      errors.push({ field: field.id, code: 'required_value', message: `${field.label} is required.` });
    }
    if (field.id === 'required_hours' && converted.value !== null && converted.value < 0) {
      errors.push({ field: field.id, code: 'negative_hours', message: 'Required hours cannot be negative.' });
    }
    if (field.id === 'email' && converted.value && !EMAIL_PATTERN.test(converted.value)) {
      errors.push({ field: field.id, code: 'invalid_email', message: 'Enter a valid email address.' });
    }
  }
  return { values, errors };
}

export function validateMapping(fields, headerCount) {
  const errors = [];
  for (const [fieldId, mapping] of Object.entries(fields || {})) {
    const field = FIELD_BY_ID.get(fieldId);
    if (!field) {
      errors.push({ field: fieldId, message: 'Unknown OJT field.' });
      continue;
    }
    if (!mapping || !Number.isInteger(mapping.sourceIndex) || mapping.sourceIndex < 0 || mapping.sourceIndex >= headerCount) {
      errors.push({ field: fieldId, message: 'Choose a valid source column.' });
      continue;
    }
    if (mapping.transform && !TRANSFORMS.has(mapping.transform)) errors.push({ field: fieldId, message: 'Choose a supported transformation.' });
  }
  return errors;
}

export function normalizeEmailForDuplicate(value) {
  const email = String(value ?? '').trim().toLowerCase();
  return EMAIL_PATTERN.test(email) ? email : null;
}

export function parseStrictDate(value) {
  return strictDate(value);
}

export function getOjtField(fieldId) {
  return FIELD_BY_ID.get(fieldId) || null;
}
