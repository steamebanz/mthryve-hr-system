-- MT-Access / MAX Thryve HRIS: run once in Supabase > SQL Editor
create table profiles(id uuid primary key references auth.users on delete cascade,email text,full_name text,role text not null check(role in('admin','employee','intern')),dept text,position text,created_at timestamptz default now());
create table pins(code text primary key,role text not null check(role in('admin','employee','intern')),dept text,expires_at timestamptz not null,used_by uuid,used_at timestamptz,created_by uuid default auth.uid());
create table profile_private(user_id uuid primary key references profiles on delete cascade,details jsonb default '{}',updated_at timestamptz default now());
create table requirements(id uuid primary key default gen_random_uuid(),user_id uuid not null references profiles on delete cascade,doc_type text not null,file_path text not null,file_name text,status text default 'submitted' check(status in('submitted','valid','rejected')),created_at timestamptz default now(),unique(user_id,doc_type));
create table messages(id bigint generated always as identity primary key,room text not null,sender uuid not null default auth.uid(),sender_name text,body text not null check(length(body)<=2000),created_at timestamptz default now());
create index on messages(room,created_at);
create or replace function is_admin() returns boolean language sql security definer set search_path=public stable as $$select exists(select 1 from profiles where id=auth.uid() and role='admin')$$;
create or replace function handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
declare p pins%rowtype;
begin
 select * into p from pins where code=upper(new.raw_user_meta_data->>'pin') and used_by is null and expires_at>now() for update;
 if not found then raise exception 'Invalid or expired invitation PIN'; end if;
 insert into profiles(id,email,full_name,role,dept) values(new.id,new.email,coalesce(new.raw_user_meta_data->>'full_name',new.email),p.role,p.dept);
 update pins set used_by=new.id,used_at=now() where code=p.code;
 return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();
alter table profiles enable row level security;alter table pins enable row level security;alter table profile_private enable row level security;alter table requirements enable row level security;alter table messages enable row level security;
create policy "profiles read" on profiles for select to authenticated using(true);
create policy "pins admin" on pins for all to authenticated using(is_admin()) with check(is_admin());
create policy "private own" on profile_private for all to authenticated using(user_id=auth.uid() or is_admin()) with check(user_id=auth.uid());
create policy "req read" on requirements for select to authenticated using(user_id=auth.uid() or is_admin());
create policy "req write" on requirements for insert to authenticated with check(user_id=auth.uid());
create policy "req replace" on requirements for update to authenticated using(user_id=auth.uid() or is_admin()) with check(user_id=auth.uid() or is_admin());
create policy "msg read" on messages for select to authenticated using(room not like 'dm:%' or auth.uid()::text=any(string_to_array(room,':')));
create policy "msg send" on messages for insert to authenticated with check(sender=auth.uid() and (room not like 'dm:%' or auth.uid()::text=any(string_to_array(room,':'))));
insert into storage.buckets(id,name,public) values('requirements','requirements',false) on conflict do nothing;
create policy "files own" on storage.objects for all to authenticated using(bucket_id='requirements' and ((storage.foldername(name))[1]=auth.uid()::text or is_admin())) with check(bucket_id='requirements' and (storage.foldername(name))[1]=auth.uid()::text);
alter publication supabase_realtime add table messages;
-- FIRST ADMIN: change the code below, run it, then sign up with that PIN
insert into pins(code,role,dept,expires_at,created_by) values('MT-ADM-CHANGE-ME','admin','HR / Admin',now()+interval '3 days',null);
