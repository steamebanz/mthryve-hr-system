-- Complete System-Wide Activity Footprinting
-- Manual migration only. This file has not been executed.

create table if not exists public.footprints (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id),
  action text not null,
  entity_type text,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.footprints
  add column if not exists actor_id uuid references public.profiles(id),
  add column if not exists action text,
  add column if not exists entity_type text,
  add column if not exists entity_id uuid,
  add column if not exists metadata jsonb,
  add column if not exists created_at timestamptz,
  add column if not exists actor_role text,
  add column if not exists module text,
  add column if not exists description text,
  add column if not exists result text;

alter table public.footprints alter column actor_id set default auth.uid();
alter table public.footprints alter column created_at set default now();
alter table public.footprints alter column metadata set default '{}'::jsonb;

create or replace function public.set_footprint_actor()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  resolved_role text;
begin
  if auth.uid() is null then
    raise exception 'An authenticated actor is required';
  end if;
  select p.role into resolved_role
  from public.profiles p
  where p.id = auth.uid();

  new.actor_id := auth.uid();
  new.actor_role := resolved_role;
  new.created_at := coalesce(new.created_at, now());
  new.metadata := coalesce(new.metadata, '{}'::jsonb);
  new.module := nullif(trim(coalesce(new.module, new.metadata->>'module')), '');
  new.description := nullif(trim(coalesce(new.description, new.metadata->>'description')), '');
  new.result := coalesce(nullif(trim(coalesce(new.result, new.metadata->>'result')), ''), 'success');
  if new.result is null then new.result := 'success'; end if;
  if new.action is not null then
    new.action := lower(regexp_replace(trim(new.action), '[^a-z0-9]+', '.', 'g'));
  end if;
  return new;
end;
$$;

drop trigger if exists set_footprint_actor_before_insert on public.footprints;
create trigger set_footprint_actor_before_insert
before insert on public.footprints
for each row execute function public.set_footprint_actor();

alter table public.footprints enable row level security;

-- Replace existing footprint policies so ordinary users cannot gain global reads
-- and historical rows cannot be changed or deleted. The insert policy still
-- requires an active authenticated profile.
do $$
declare
  policy record;
begin
  for policy in
    select polname
    from pg_policies
    where schemaname = 'public' and tablename = 'footprints'
  loop
    execute format('drop policy if exists %I on public.footprints', policy.polname);
  end loop;
end;
$$;

create policy footprints_select_management_hr_admin
on public.footprints
for select
to authenticated
using (
  exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.status = 'active'
      and p.role in ('management', 'hr_admin')
  )
);

create policy footprints_insert_authenticated
on public.footprints
for insert
to authenticated
with check (
  exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.status = 'active'
  )
);

create index if not exists footprints_created_at_id_idx
  on public.footprints (created_at desc, id);
create index if not exists footprints_actor_id_idx
  on public.footprints (actor_id);
create index if not exists footprints_action_idx
  on public.footprints (action);
create index if not exists footprints_entity_id_idx
  on public.footprints (entity_id);
