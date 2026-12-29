-- Run AFTER supabase-update-v2.sql. Adds the shared records table used by HR recruitment, Live Ops, Creatives, E-commerce, Interns, Suggestion Box and request history.
create table records(id uuid primary key default gen_random_uuid(),kind text not null,owner uuid not null default auth.uid(),subject uuid,data jsonb not null default '{}',created_at timestamptz default now(),updated_at timestamptz default now());
create index on records(kind,created_at);
alter table records enable row level security;
create or replace function rec_ok(k text,subj uuid) returns boolean language sql security definer stable set search_path=public as $$
select case
 when k in('applicant','requisition') then is_admin()
 when k in('suggest','creative','ecom','request') then true
 when k='live' then (subj=auth.uid() or (can_see(subj) and exists(select 1 from profiles where id=auth.uid() and role in('management','oic'))))
 when k='hours' then (is_admin() or (can_see(subj) and exists(select 1 from profiles where id=auth.uid() and role='intern_admin')))
 else false end $$;
create policy "rec read" on records for select to authenticated using(case when kind in('applicant','requisition') then is_admin() when kind='suggest' then owner=auth.uid() or is_admin() else owner=auth.uid() or subject=auth.uid() or can_see(coalesce(subject,owner)) end);
create policy "rec add" on records for insert to authenticated with check(owner=auth.uid() and rec_ok(kind,subject));
create policy "rec edit" on records for update to authenticated using(rec_ok(kind,subject) and (owner=auth.uid() or kind in('live','hours') or is_admin() or (kind='request' and can_see(owner))));
create policy "rec del" on records for delete to authenticated using((owner=auth.uid() and rec_ok(kind,subject)) or is_admin());
drop policy if exists "private own" on profile_private;
create policy "private own" on profile_private for all to authenticated using(user_id=auth.uid() or can_see(user_id)) with check(user_id=auth.uid());
alter publication supabase_realtime add table records;
