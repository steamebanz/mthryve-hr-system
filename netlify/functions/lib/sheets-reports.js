'use strict';

const definitions = {
  manpower: { headers: ['Department', 'Position', 'Requested', 'Status', 'Approval', 'Created date'] },
  coc: { headers: ['Personnel', 'Certificate number', 'Status', 'Issue date'] },
  coe: { headers: ['Personnel', 'Certificate number', 'Status', 'Issue date'] },
  attendance: { headers: ['Intern', 'Attendance date', 'Time In', 'Time Out', 'Rendered hours', 'Status'] },
  ojt: { headers: ['Intern', 'Status', 'Required hours', 'Rendered hours', 'Remaining hours', 'Progress'] },
  recruitment: { headers: ['Applicant', 'Position', 'Department', 'Stage', 'Created date'] },
  sod: { headers: ['Intern', 'Report date', 'Type', 'Report', 'Status', 'Submitted at'] }
};

async function loadReport(id, read) {
  if (!Object.hasOwn(definitions, id)) throw new Error('Unsupported report category.');
  const day = value => value ? String(value).slice(0, 10) : '';
  const index = rows => Object.fromEntries(rows.map(row => [row.id, row]));
  const profiles = async (rows, key) => {
    const ids = [...new Set(rows.map(row => row[key]).filter(Boolean))];
    const parts = [];
    for (let i = 0; i < ids.length; i += 100) {
      parts.push(...await read('profiles', 'id,full_name', { id: 'in.(' + ids.slice(i, i + 100).join(',') + ')' }));
    }
    return index(parts);
  };
  let rows;
  if (id === 'manpower') {
    const [records, departments] = await Promise.all([
      read('manpower_records', 'id,department_id,position,headcount,status,approval_status,created_at'),
      read('departments', 'id,name')
    ]);
    const deps = index(departments);
    rows = records.map(r => [deps[r.department_id]?.name || 'Department unavailable', r.position, r.headcount, r.status, r.approval_status, day(r.created_at)]);
  } else if (id === 'coc' || id === 'coe') {
    const records = await read('certificate_records', 'id,profile_id,certificate_type,status,certificate_number,issued_at', { certificate_type: 'eq.' + id.toUpperCase() });
    const names = await profiles(records, 'profile_id');
    rows = records.map(r => [names[r.profile_id]?.full_name || 'Profile unavailable', r.certificate_number, r.status, day(r.issued_at)]);
  } else if (id === 'attendance') {
    const records = await read('attendance', 'id,user_id,attendance_date,time_in,time_out,rendered_hours', {}, 'attendance_date.desc,id.asc');
    const names = await profiles(records, 'user_id');
    rows = records.map(r => [names[r.user_id]?.full_name || 'Profile unavailable', r.attendance_date, r.time_in, r.time_out, r.rendered_hours, r.time_out ? 'Timed Out' : 'Timed In']);
  } else if (id === 'ojt') {
    const records = await read('ojt_masterlist', 'id,profile_id,name,status,required_hours,rendering_hours');
    rows = records.map(r => {
      const required = r.required_hours, rendered = r.rendering_hours;
      const valid = value => value != null && value !== '' && Number.isFinite(Number(value)) && Number(value) >= 0;
      return [r.name, r.status, required, rendered,
        valid(required) && valid(rendered) ? Math.max(Number(required) - Number(rendered), 0).toFixed(2) : null,
        valid(required) && valid(rendered) && Number(required) > 0 ? Math.min(Number(rendered) / Number(required) * 100, 100).toFixed(1) + '%' : null];
    });
  } else if (id === 'recruitment') {
    const [records, applicants, requisitions, departments] = await Promise.all([
      read('ats_applications', 'id,applicant_id,requisition_id,stage,created_at'),
      read('applicants', 'id,full_name'), read('manpower_records', 'id,position,department_id'),
      read('departments', 'id,name')
    ]);
    const people = index(applicants), reqs = index(requisitions), deps = index(departments);
    rows = records.map(r => {
      const req = reqs[r.requisition_id];
      return [people[r.applicant_id]?.full_name || 'Applicant unavailable', req?.position || 'Requisition unavailable',
        (req && deps[req.department_id]?.name) || 'Department unavailable', r.stage, day(r.created_at)];
    });
  } else {
    const records = await read('daily_reports', 'id,user_id,report_date,report_type,body,status,created_at', {}, 'report_date.desc,id.asc');
    const names = await profiles(records, 'user_id');
    rows = records.map(r => [names[r.user_id]?.full_name || 'Profile unavailable', r.report_date, r.report_type, r.body, r.status, r.created_at]);
  }
  return [definitions[id].headers, ...rows];
}

module.exports = { definitions, loadReport };
