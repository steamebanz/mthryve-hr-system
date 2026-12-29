-- Read-only review query. Run manually in Supabase.
-- This reports the live ojt_masterlist mapping evidence for human confirmation.

with current_assignment as (
  select distinct on (p.profile_id)
    p.profile_id,
    d.name as department_name,
    'personnel_assignments effective_end_date is null'::text as evidence
  from public.personnel p
  join public.personnel_assignments pa on pa.personnel_id = p.id
  join public.departments d on d.id = pa.department_id
  where pa.effective_end_date is null
  order by p.profile_id, pa.effective_start_date desc nulls last
),
personnel_assignment as (
  select distinct on (p.profile_id)
    p.profile_id,
    d.name as department_name,
    'personnel.department_id'::text as evidence
  from public.personnel p
  join public.departments d on d.id = p.department_id
  order by p.profile_id, p.id::text
),
profile_assignment as (
  select
    p.id as profile_id,
    d.name as department_name,
    'profiles.department_id -> departments.name'::text as evidence
  from public.profiles p
  join public.departments d on d.id = p.department_id
)
select
  m.id as existing_ojt_masterlist_uuid,
  m.name as intern_name,
  coalesce(
    ca.department_name,
    pe.department_name,
    pr.department_name
  ) as identified_department,
  coalesce(
    ca.evidence,
    pe.evidence,
    pr.evidence,
    'No verified department evidence found'
  ) as evidence,
  m.intern_id as existing_intern_id,
  case
    when m.intern_id is not null then 'Preserve existing ID'
    when coalesce(ca.department_name, pe.department_name, pr.department_name) is not null then
      case
        when coalesce(ca.evidence, pe.evidence, pr.evidence) like '%current%' then 'High'
        else 'Medium'
      end
    else 'Low'
  end as confidence
from public.ojt_masterlist m
left join current_assignment ca on ca.profile_id = m.profile_id
left join personnel_assignment pe on pe.profile_id = m.profile_id
left join profile_assignment pr on pr.profile_id = m.profile_id
order by m.name nulls last, m.id::text;
