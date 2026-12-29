-- Run AFTER supabase-schema.sql (safe on a fresh project). Adds new roles, wizard sign-up, resignations, notifications, reports.
create or replace function can_see(uid uuid) returns boolean language sql security definer stable set search_path=public as $$select exists(select 1 from profiles me,profiles t where me.id=auth.uid() and t.id=uid and (me.role='management' or (me.role='oic' and t.role='employee' and t.dept=me.dept) or (me.role='intern_admin' and t.role='intern')))$$;
alter table profiles drop constraint if exists profiles_role_check;
update profiles set role='management' where role='admin';
alter table profiles add constraint profiles_role_check check(role in('management','oic','employee','intern_admin','intern'));
alter table profiles add column if not exists requested_role text, add column if not exists status text default 'approved';
create or replace function is_admin() returns boolean language sql security definer set search_path=public stable as $$select exists(select 1 from profiles where id=auth.uid() and role='management')$$;
create or replace function is_supervisor() returns boolean language sql security definer set search_path=public stable as $$select exists(select 1 from profiles where id=auth.uid() and role in('management','oic','intern_admin'))$$;
create or replace function create_profile(uid uuid,em text,m jsonb) returns void language plpgsql security definer set search_path=public as $$
declare rr text:=m->>'requested_role'; first boolean; eff text;
begin
 if exists(select 1 from profiles where id=uid) then return; end if;
 if rr not in('management','oic','employee','intern_admin','intern') then raise exception 'Invalid role'; end if;
 first:=not exists(select 1 from profiles where role='management');
 eff:=case when first then 'management' when rr='intern' then 'intern' else 'employee' end;
 insert into profiles(id,email,full_name,role,requested_role,dept,position,status) values(uid,em,trim(coalesce(m->>'first_name','')||' '||coalesce(m->>'last_name','')),eff,rr,m->>'dept',m->>'position',case when first or rr in('employee','intern') then 'approved' else 'pending' end);
 insert into profile_private(user_id,details) values(uid,coalesce(m->'details','{}'));
end $$;
create or replace function handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin if new.raw_user_meta_data ? 'requested_role' then perform create_profile(new.id,new.email,new.raw_user_meta_data); end if; return new; end $$;
create or replace function complete_profile(m jsonb) returns void language plpgsql security definer set search_path=public as $$
begin perform create_profile(auth.uid(),(select email from auth.users where id=auth.uid()),m); end $$;
create policy "profiles admin update" on profiles for update to authenticated using(is_admin()) with check(is_admin());
create table notifications(id bigint generated always as identity primary key,user_id uuid not null references profiles on delete cascade,text text not null,read boolean default false,created_at timestamptz default now());
create table resignations(id uuid primary key default gen_random_uuid(),user_id uuid not null references profiles on delete cascade,supervisor_id uuid references profiles,reason text,file_path text,status text default 'submitted' check(status in('submitted','coaching','declined','offboarding','completed')),coaching_date date,coaching_notes text,decision text,res_type text,submitted_date date,end_date date,checklist jsonb default '{}',created_at timestamptz default now());
create table manpower_requests(id uuid primary key default gen_random_uuid(),requested_by uuid default auth.uid(),dept text,position text,headcount int default 1,reason text,resignation_id uuid references resignations,status text default 'open',created_at timestamptz default now());
create table daily_reports(id uuid primary key default gen_random_uuid(),user_id uuid not null references profiles on delete cascade,type text not null check(type in('SOD','Mid Day','EOD')),body text not null,day date not null,similarity numeric default 0,created_at timestamptz default now(),unique(user_id,type,day));
alter table notifications enable row level security;alter table resignations enable row level security;alter table manpower_requests enable row level security;alter table daily_reports enable row level security;
create policy "ntf read" on notifications for select to authenticated using(user_id=auth.uid());
create policy "ntf mark" on notifications for update to authenticated using(user_id=auth.uid());
create policy "ntf send" on notifications for insert to authenticated with check(auth.uid() is not null);
create policy "res read" on resignations for select to authenticated using(user_id=auth.uid() or supervisor_id=auth.uid() or is_admin());
create policy "res file" on resignations for insert to authenticated with check(user_id=auth.uid() and status='submitted');
create policy "res sup" on resignations for update to authenticated using(supervisor_id=auth.uid() or is_admin());
create policy "res own checklist" on resignations for update to authenticated using(user_id=auth.uid() and status='offboarding');
create policy "mp insert" on manpower_requests for insert to authenticated with check(requested_by=auth.uid() and exists(select 1 from profiles where id=auth.uid() and role='oic'));
create policy "mp read" on manpower_requests for select to authenticated using(requested_by=auth.uid() or is_admin());
create policy "dr insert" on daily_reports for insert to authenticated with check(user_id=auth.uid());
create policy "dr read" on daily_reports for select to authenticated using(user_id=auth.uid() or can_see(user_id));
alter publication supabase_realtime add table notifications;

drop policy if exists "req read" on requirements; create policy "req read" on requirements for select to authenticated using(user_id=auth.uid() or can_see(user_id));
drop policy if exists "req replace" on requirements; create policy "req replace" on requirements for update to authenticated using(user_id=auth.uid() or can_see(user_id)) with check(user_id=auth.uid() or can_see(user_id));
drop policy if exists "files own" on storage.objects;
create policy "files own" on storage.objects for all to authenticated using(bucket_id='requirements' and ((storage.foldername(name))[1]=auth.uid()::text or can_see(((storage.foldername(name))[1])::uuid))) with check(bucket_id='requirements' and (storage.foldername(name))[1]=auth.uid()::text);
create table infractions(id uuid primary key default gen_random_uuid(),user_id uuid not null references profiles on delete cascade,filed_by uuid default auth.uid(),kind text check(kind in('Merit','Demerit')),points int not null,reason text not null,created_at timestamptz default now());
alter table infractions enable row level security;
create policy "inf read" on infractions for select to authenticated using(user_id=auth.uid() or can_see(user_id));
create policy "inf file" on infractions for insert to authenticated with check(filed_by=auth.uid() and can_see(user_id) and exists(select 1 from profiles where id=auth.uid() and role in('management','oic')));
create table announcements(id uuid primary key default gen_random_uuid(),author uuid default auth.uid(),author_name text,title text not null,body text,audience text default 'all' check(audience in('all','interns')),created_at timestamptz default now());
alter table announcements enable row level security;
create policy "ann read" on announcements for select to authenticated using(audience='all' or exists(select 1 from profiles where id=auth.uid() and role in('management','intern','intern_admin')));
create policy "ann post" on announcements for insert to authenticated with check(author=auth.uid() and (is_admin() or (audience='interns' and exists(select 1 from profiles where id=auth.uid() and role='intern_admin'))));
create policy "ann del" on announcements for delete to authenticated using(author=auth.uid() or is_admin());
