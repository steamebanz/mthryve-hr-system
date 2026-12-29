-- M-Thryve display-ID migration
-- Manual execution only.
-- Keeps existing UUID primary keys and relationships unchanged.

-- ---------------------------------------------------------------------------
-- Sequences
-- ---------------------------------------------------------------------------

create sequence if not exists public.mt_requests_short_seq;
create sequence if not exists public.mt_events_short_seq;
create sequence if not exists public.mt_manpower_short_seq;
create sequence if not exists public.mt_coc_short_seq;
create sequence if not exists public.mt_coe_short_seq;
create sequence if not exists public.mt_applications_short_seq;
create sequence if not exists public.mt_intern_cr_short_seq;
create sequence if not exists public.mt_intern_ec_short_seq;
create sequence if not exists public.mt_intern_ha_short_seq;
create sequence if not exists public.mt_intern_it_short_seq;
create sequence if not exists public.mt_intern_lo_short_seq;

-- ---------------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------------

do $$
begin
  if to_regclass('public.requests') is not null then
    execute 'alter table public.requests add column if not exists short_id text';
  end if;
  if to_regclass('public.calendar_events') is not null then
    execute 'alter table public.calendar_events add column if not exists short_id text';
  end if;
  if to_regclass('public.manpower_records') is not null then
    execute 'alter table public.manpower_records add column if not exists short_id text';
  end if;
  if to_regclass('public.manpower_requests') is not null then
    execute 'alter table public.manpower_requests add column if not exists short_id text';
  end if;
  if to_regclass('public.certificate_records') is not null then
    execute 'alter table public.certificate_records add column if not exists short_id text';
  end if;
  if to_regclass('public.ats_applications') is not null then
    execute 'alter table public.ats_applications add column if not exists short_id text';
  end if;
  if to_regclass('public.ojt_masterlist') is not null then
    execute 'alter table public.ojt_masterlist add column if not exists intern_id text';
  end if;
  if to_regclass('public.ojt_applications') is not null then
    execute 'alter table public.ojt_applications add column if not exists intern_id text';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Unique indexes
-- ---------------------------------------------------------------------------

do $$
begin
  if to_regclass('public.requests') is not null then
    execute 'create unique index if not exists requests_short_id_uidx on public.requests(short_id) where short_id is not null';
  end if;
  if to_regclass('public.calendar_events') is not null then
    execute 'create unique index if not exists calendar_events_short_id_uidx on public.calendar_events(short_id) where short_id is not null';
  end if;
  if to_regclass('public.manpower_records') is not null then
    execute 'create unique index if not exists manpower_records_short_id_uidx on public.manpower_records(short_id) where short_id is not null';
  end if;
  if to_regclass('public.manpower_requests') is not null then
    execute 'create unique index if not exists manpower_requests_short_id_uidx on public.manpower_requests(short_id) where short_id is not null';
  end if;
  if to_regclass('public.certificate_records') is not null then
    execute 'create unique index if not exists certificate_records_short_id_uidx on public.certificate_records(short_id) where short_id is not null';
  end if;
  if to_regclass('public.ats_applications') is not null then
    execute 'create unique index if not exists ats_applications_short_id_uidx on public.ats_applications(short_id) where short_id is not null';
  end if;
  if to_regclass('public.ojt_masterlist') is not null then
    execute 'create unique index if not exists ojt_masterlist_intern_id_uidx on public.ojt_masterlist(intern_id) where intern_id is not null';
  end if;
  if to_regclass('public.ojt_applications') is not null then
    execute 'create unique index if not exists ojt_applications_intern_id_uidx on public.ojt_applications(intern_id) where intern_id is not null';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Backfills: null values only
-- ---------------------------------------------------------------------------

do $$
declare
  table_name text;
  prefix text;
  seq_name regclass;
  highest bigint;
  next_number bigint;
  candidate text;
  record_row record;
  found boolean;
begin
  foreach table_name in array array['requests', 'calendar_events'] loop
    if to_regclass('public.' || table_name) is not null then
      if table_name = 'requests' then
        prefix := 'REQ';
        seq_name := 'public.mt_requests_short_seq'::regclass;
      else
        prefix := 'EVT';
        seq_name := 'public.mt_events_short_seq'::regclass;
      end if;

      execute format(
        'select coalesce(max(substring(short_id from ''^%s-([0-9]+)$'' )::bigint), 0)
         from public.%I',
        prefix,
        table_name
      ) into highest;
      next_number := highest + 1;

      for record_row in execute format(
        'select id from public.%I where short_id is null order by id::text',
        table_name
      ) loop
        loop
          candidate := prefix || '-' || lpad(next_number::text, 4, '0');
          execute format(
            'select exists(select 1 from public.%I where short_id = $1)',
            table_name
          ) into found using candidate;
          exit when not found;
          next_number := next_number + 1;
        end loop;

        execute format(
          'update public.%I set short_id = $1 where id = $2 and short_id is null',
          table_name
        ) using candidate, record_row.id;
        next_number := next_number + 1;
      end loop;

      execute 'select setval($1, $2, false)' using seq_name, next_number;
    end if;
  end loop;
end;
$$;

do $$
declare
  table_name text;
  highest bigint;
  next_number bigint;
  candidate text;
  record_row record;
  found boolean;
begin
  foreach table_name in array array['manpower_records', 'manpower_requests'] loop
    if to_regclass('public.' || table_name) is not null then
      execute format(
        'select coalesce(max(substring(short_id from ''^REQS-([0-9]+)$'' )::bigint), 0)
         from public.%I',
        table_name
      ) into highest;
      next_number := highest + 1;

      for record_row in execute format(
        'select id from public.%I where short_id is null order by id::text',
        table_name
      ) loop
        loop
          candidate := 'REQS-' || lpad(next_number::text, 4, '0');
          execute format(
            'select exists(select 1 from public.%I where short_id = $1)',
            table_name
          ) into found using candidate;
          exit when not found;
          next_number := next_number + 1;
        end loop;

        execute format(
          'update public.%I set short_id = $1 where id = $2 and short_id is null',
          table_name
        ) using candidate, record_row.id;
        next_number := next_number + 1;
      end loop;

      execute 'select setval($1, $2, false)'
        using 'public.mt_manpower_short_seq'::regclass, next_number;
    end if;
  end loop;
end;
$$;

do $$
declare
  cert_type text;
  seq_name regclass;
  highest bigint;
  next_number bigint;
  candidate text;
  record_row record;
  found boolean;
begin
  if to_regclass('public.certificate_records') is not null then
    foreach cert_type in array array['COC', 'COE'] loop
      execute format(
        'select coalesce(max(substring(short_id from ''^%s-([0-9]+)$'' )::bigint), 0)
         from public.certificate_records
         where upper(certificate_type) = $1',
        cert_type
      ) into highest using cert_type;
      next_number := highest + 1;

      for record_row in execute
        'select id from public.certificate_records
         where short_id is null
           and upper(certificate_type) = $1
         order by id::text'
        using cert_type
      loop
        loop
          candidate := cert_type || '-' || lpad(next_number::text, 4, '0');
          execute 'select exists(select 1 from public.certificate_records where short_id = $1)'
            into found using candidate;
          exit when not found;
          next_number := next_number + 1;
        end loop;

        execute 'update public.certificate_records
                 set short_id = $1
                 where id = $2 and short_id is null'
          using candidate, record_row.id;
        next_number := next_number + 1;
      end loop;

      seq_name := case cert_type
        when 'COC' then 'public.mt_coc_short_seq'::regclass
        when 'COE' then 'public.mt_coe_short_seq'::regclass
      end;
      execute 'select setval($1, $2, false)' using seq_name, next_number;
    end loop;
  end if;
end;
$$;

do $$
declare
  highest bigint;
  next_number bigint;
  candidate text;
  record_row record;
  found boolean;
begin
  if to_regclass('public.ats_applications') is not null then
    execute
      'select coalesce(max(substring(short_id from ''^APP-([0-9]+)$'' )::bigint), 0)
       from public.ats_applications'
      into highest;
    next_number := highest + 1;

    for record_row in execute
      'select id from public.ats_applications
       where short_id is null
       order by id::text'
    loop
      loop
        candidate := 'APP-' || lpad(next_number::text, 4, '0');
        execute 'select exists(select 1 from public.ats_applications where short_id = $1)'
          into found using candidate;
        exit when not found;
        next_number := next_number + 1;
      end loop;

      execute 'update public.ats_applications
               set short_id = $1
               where id = $2 and short_id is null'
        using candidate, record_row.id;
      next_number := next_number + 1;
    end loop;

    execute 'select setval($1, $2, false)'
      using 'public.mt_applications_short_seq'::regclass, next_number;
  end if;
end;
$$;

-- OJT Intern IDs use the existing department relation:
-- Creatives=CR, E-Commerce=EC, HR & Admin=HA, IT=IT, Live Operations=LO.
do $$
declare
  record_row record;
  department_name text;
  prefix text;
  highest bigint;
  next_number bigint;
  candidate text;
  found boolean;
  seq_name regclass;
begin
  if to_regclass('public.ojt_masterlist') is not null then
    for record_row in execute
      'select m.id, m.profile_id
       from public.ojt_masterlist m
       where m.intern_id is null
       order by m.id::text'
    loop
      department_name := '';
      if to_regclass('public.departments') is not null
        and exists (
          select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'ojt_masterlist'
            and column_name = 'department_id'
        )
      then
        execute 'select d.name
                 from public.ojt_masterlist m
                 left join public.departments d on d.id = m.department_id
                 where m.id = $1'
          into department_name using record_row.id;
      end if;

      if coalesce(department_name, '') = ''
        and to_jsonb(new) ? 'profile_id'
        and to_regclass('public.personnel') is not null
        and to_regclass('public.personnel_assignments') is not null
      then
        select d.name into department_name
        from public.personnel p
        join public.personnel_assignments pa on pa.personnel_id = p.id
        left join public.departments d on d.id = pa.department_id
        where p.profile_id = (to_jsonb(new)->>'profile_id')::uuid
          and pa.effective_end_date is null
        order by pa.effective_start_date desc nulls last
        limit 1;
      end if;

      if coalesce(department_name, '') = ''
        and to_jsonb(new) ? 'profile_id'
        and to_regclass('public.personnel') is not null
      then
        select d.name into department_name
        from public.personnel p
        left join public.departments d on d.id = p.department_id
        where p.profile_id = (to_jsonb(new)->>'profile_id')::uuid
        order by p.id::text
        limit 1;
      end if;

      if coalesce(department_name, '') = ''
        and to_regclass('public.personnel') is not null
        and to_regclass('public.personnel_assignments') is not null
        and exists (
          select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'personnel'
            and column_name = 'profile_id'
        )
        and exists (
          select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'personnel_assignments'
            and column_name in ('personnel_id', 'department_id')
        )
      then
        select d.name into department_name
        from public.personnel p
        join public.personnel_assignments pa on pa.personnel_id = p.id
        left join public.departments d on d.id = pa.department_id
        where p.profile_id = record_row.profile_id
          and pa.effective_end_date is null
        order by pa.effective_start_date desc nulls last
        limit 1;
      end if;

      if coalesce(department_name, '') = ''
        and to_regclass('public.personnel') is not null
      then
        select d.name into department_name
        from public.personnel p
        left join public.departments d on d.id = p.department_id
        where p.profile_id = record_row.profile_id
        order by p.id::text
        limit 1;
      end if;

      if coalesce(department_name, '') = ''
        and record_row.profile_id is not null
        and to_regclass('public.profiles') is not null
        and to_regclass('public.departments') is not null
      then
        select d.name into department_name
        from public.profiles p
        left join public.departments d on d.id = p.department_id
        where p.id = record_row.profile_id;
      end if;

      department_name := lower(coalesce(department_name, ''));
      if department_name like '%creative%' then
        prefix := 'CR';
      elsif department_name like '%e-commerce%'
         or department_name like '%ecommerce%'
         or department_name like '%e commerce%' then
        prefix := 'EC';
      elsif department_name like '%hr%'
         or department_name like '%human resource%'
         or department_name like '%administrative%' then
        prefix := 'HA';
      elsif department_name like '%information technology%'
         or department_name = 'it' then
        prefix := 'IT';
      elsif department_name like '%live operation%' then
        prefix := 'LO';
      else
        continue;
      end if;

      if prefix = 'IT' then
        execute
          'select coalesce(max(substring(intern_id from ''^IT([0-9]+)$'' )::bigint), 0)
           from public.ojt_masterlist'
          into highest;
      else
        execute format(
          'select coalesce(max(substring(intern_id from ''^%s-([0-9]+)$'' )::bigint), 0)
           from public.ojt_masterlist',
          prefix
        ) into highest;
      end if;
      next_number := highest + 1;

      loop
        candidate := case prefix
          when 'IT' then 'IT' || lpad(next_number::text, 3, '0')
          else prefix || '-' || lpad(next_number::text, 3, '0')
        end;
        execute 'select exists(select 1 from public.ojt_masterlist where intern_id = $1)'
          into found using candidate;
        exit when not found;
        next_number := next_number + 1;
      end loop;

      execute 'update public.ojt_masterlist
               set intern_id = $1
               where id = $2 and intern_id is null'
        using candidate, record_row.id;
    end loop;

    foreach prefix in array array['CR', 'EC', 'HA', 'IT', 'LO'] loop
      if prefix = 'IT' then
        execute
          'select coalesce(max(substring(intern_id from ''^IT([0-9]+)$'' )::bigint), 0)
           from public.ojt_masterlist'
          into highest;
      else
        execute format(
          'select coalesce(max(substring(intern_id from ''^%s-([0-9]+)$'' )::bigint), 0)
           from public.ojt_masterlist',
          prefix
        ) into highest;
      end if;

      seq_name := case prefix
        when 'CR' then 'public.mt_intern_cr_short_seq'::regclass
        when 'EC' then 'public.mt_intern_ec_short_seq'::regclass
        when 'HA' then 'public.mt_intern_ha_short_seq'::regclass
        when 'IT' then 'public.mt_intern_it_short_seq'::regclass
        when 'LO' then 'public.mt_intern_lo_short_seq'::regclass
      end;
      execute 'select setval($1, $2, false)'
        using seq_name, greatest(highest + 1, 1::bigint);
    end loop;

    if to_regclass('public.ojt_applications') is not null then
      execute
        'update public.ojt_applications a
         set intern_id = m.intern_id
         from public.ojt_masterlist m
         where a.intern_id is null
           and m.intern_id is not null
           and (
             (m.application_id is not null and m.application_id = a.id)
             or (m.profile_id is not null and m.profile_id = a.profile_id)
           )';
    end if;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Fixed trigger functions
-- ---------------------------------------------------------------------------

create or replace function public.mt_generate_request_short_id()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if new.short_id is null then
    new.short_id := 'REQ-' || lpad(nextval('public.mt_requests_short_seq')::text, 4, '0');
  end if;
  return new;
end;
$$;

create or replace function public.mt_generate_event_short_id()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if new.short_id is null then
    new.short_id := 'EVT-' || lpad(nextval('public.mt_events_short_seq')::text, 4, '0');
  end if;
  return new;
end;
$$;

create or replace function public.mt_generate_manpower_short_id()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if new.short_id is null then
    new.short_id := 'REQS-' || lpad(nextval('public.mt_manpower_short_seq')::text, 4, '0');
  end if;
  return new;
end;
$$;

create or replace function public.mt_generate_certificate_short_id()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if new.short_id is null then
    if upper(coalesce(new.certificate_type, '')) = 'COE' then
      new.short_id := 'COE-' || lpad(nextval('public.mt_coe_short_seq')::text, 4, '0');
    else
      new.short_id := 'COC-' || lpad(nextval('public.mt_coc_short_seq')::text, 4, '0');
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.mt_generate_application_short_id()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if new.short_id is null then
    new.short_id := 'APP-' || lpad(nextval('public.mt_applications_short_seq')::text, 4, '0');
  end if;
  return new;
end;
$$;

create or replace function public.mt_generate_intern_id()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  department_name text := '';
  prefix text := 'LO';
begin
  if new.intern_id is not null then
    return new;
  end if;

  if to_jsonb(new) ? 'department_id'
    and to_jsonb(new)->>'department_id' is not null
    and to_regclass('public.departments') is not null
  then
    select d.name into department_name
    from public.departments d
    where d.id = (to_jsonb(new)->>'department_id')::uuid;
  end if;

  if coalesce(department_name, '') = ''
    and to_jsonb(new) ? 'department'
  then
    department_name := to_jsonb(new)->>'department';
  end if;

  if coalesce(department_name, '') = ''
    and to_jsonb(new) ? 'department_name'
  then
    department_name := to_jsonb(new)->>'department_name';
  end if;

  if new.profile_id is not null
    and to_regclass('public.profiles') is not null
    and to_regclass('public.departments') is not null
  then
    select d.name into department_name
    from public.profiles p
    left join public.departments d on d.id = p.department_id
    where p.id = new.profile_id;
  end if;

  department_name := lower(coalesce(department_name, ''));
  if department_name like '%creative%' then
    prefix := 'CR';
  elsif department_name like '%e-commerce%'
     or department_name like '%ecommerce%'
     or department_name like '%e commerce%' then
    prefix := 'EC';
  elsif department_name like '%hr%'
     or department_name like '%human resource%'
     or department_name like '%administrative%' then
    prefix := 'HA';
  elsif department_name like '%information technology%'
     or department_name = 'it' then
    prefix := 'IT';
  elsif department_name like '%live operation%' then
    prefix := 'LO';
  else
    raise exception 'Cannot generate an Intern ID: department assignment is missing or unrecognized (%)', coalesce(department_name, 'unknown');
  end if;

  if prefix = 'CR' then
    new.intern_id := 'CR-' || lpad(nextval('public.mt_intern_cr_short_seq')::text, 3, '0');
  elsif prefix = 'EC' then
    new.intern_id := 'EC-' || lpad(nextval('public.mt_intern_ec_short_seq')::text, 3, '0');
  elsif prefix = 'HA' then
    new.intern_id := 'HA-' || lpad(nextval('public.mt_intern_ha_short_seq')::text, 3, '0');
  elsif prefix = 'IT' then
    new.intern_id := 'IT' || lpad(nextval('public.mt_intern_it_short_seq')::text, 3, '0');
  else
    new.intern_id := 'LO-' || lpad(nextval('public.mt_intern_lo_short_seq')::text, 3, '0');
  end if;
  return new;
end;
$$;

create or replace function public.mt_mirror_ojt_application_intern_id()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if new.intern_id is null then
    select m.intern_id into new.intern_id
    from public.ojt_masterlist m
    where m.intern_id is not null
      and (
        (m.application_id is not null and m.application_id = new.id)
        or (m.profile_id is not null and m.profile_id = new.profile_id)
      )
    limit 1;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Idempotent trigger installation
-- ---------------------------------------------------------------------------

do $$
begin
  if to_regclass('public.requests') is not null then
    execute 'drop trigger if exists mt_requests_short_id_trigger on public.requests';
    execute 'create trigger mt_requests_short_id_trigger before insert on public.requests for each row execute function public.mt_generate_request_short_id()';
  end if;
  if to_regclass('public.calendar_events') is not null then
    execute 'drop trigger if exists mt_calendar_events_short_id_trigger on public.calendar_events';
    execute 'create trigger mt_calendar_events_short_id_trigger before insert on public.calendar_events for each row execute function public.mt_generate_event_short_id()';
  end if;
  if to_regclass('public.manpower_records') is not null then
    execute 'drop trigger if exists mt_manpower_records_short_id_trigger on public.manpower_records';
    execute 'create trigger mt_manpower_records_short_id_trigger before insert on public.manpower_records for each row execute function public.mt_generate_manpower_short_id()';
  end if;
  if to_regclass('public.manpower_requests') is not null then
    execute 'drop trigger if exists mt_manpower_requests_short_id_trigger on public.manpower_requests';
    execute 'create trigger mt_manpower_requests_short_id_trigger before insert on public.manpower_requests for each row execute function public.mt_generate_manpower_short_id()';
  end if;
  if to_regclass('public.certificate_records') is not null then
    execute 'drop trigger if exists mt_certificate_records_short_id_trigger on public.certificate_records';
    execute 'create trigger mt_certificate_records_short_id_trigger before insert on public.certificate_records for each row execute function public.mt_generate_certificate_short_id()';
  end if;
  if to_regclass('public.ats_applications') is not null then
    execute 'drop trigger if exists mt_ats_applications_short_id_trigger on public.ats_applications';
    execute 'create trigger mt_ats_applications_short_id_trigger before insert on public.ats_applications for each row execute function public.mt_generate_application_short_id()';
  end if;
  if to_regclass('public.ojt_masterlist') is not null then
    execute 'drop trigger if exists mt_ojt_masterlist_intern_id_trigger on public.ojt_masterlist';
    execute 'create trigger mt_ojt_masterlist_intern_id_trigger before insert on public.ojt_masterlist for each row execute function public.mt_generate_intern_id()';
  end if;
  if to_regclass('public.ojt_applications') is not null then
    execute 'drop trigger if exists mt_ojt_applications_intern_id_trigger on public.ojt_applications';
    execute 'create trigger mt_ojt_applications_intern_id_trigger before insert on public.ojt_applications for each row execute function public.mt_mirror_ojt_application_intern_id()';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Restrict direct generator/sequence access
-- ---------------------------------------------------------------------------

do $$
declare
  role_name text;
  function_name text;
begin
  foreach role_name in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = role_name) then
      execute format('revoke all on sequence public.mt_requests_short_seq from %I', role_name);
      execute format('revoke all on sequence public.mt_events_short_seq from %I', role_name);
      execute format('revoke all on sequence public.mt_manpower_short_seq from %I', role_name);
      execute format('revoke all on sequence public.mt_coc_short_seq from %I', role_name);
      execute format('revoke all on sequence public.mt_coe_short_seq from %I', role_name);
      execute format('revoke all on sequence public.mt_applications_short_seq from %I', role_name);
      execute format('revoke all on sequence public.mt_intern_cr_short_seq from %I', role_name);
      execute format('revoke all on sequence public.mt_intern_ec_short_seq from %I', role_name);
      execute format('revoke all on sequence public.mt_intern_ha_short_seq from %I', role_name);
      execute format('revoke all on sequence public.mt_intern_it_short_seq from %I', role_name);
      execute format('revoke all on sequence public.mt_intern_lo_short_seq from %I', role_name);

      foreach function_name in array array[
        'public.mt_generate_request_short_id',
        'public.mt_generate_event_short_id',
        'public.mt_generate_manpower_short_id',
        'public.mt_generate_certificate_short_id',
        'public.mt_generate_application_short_id',
        'public.mt_generate_intern_id',
        'public.mt_mirror_ojt_application_intern_id'
      ] loop
        execute format('revoke all on function %s() from %I', function_name, role_name);
      end loop;
    end if;
  end loop;
end;
$$;

revoke all on function public.mt_generate_request_short_id() from public;
revoke all on function public.mt_generate_event_short_id() from public;
revoke all on function public.mt_generate_manpower_short_id() from public;
revoke all on function public.mt_generate_certificate_short_id() from public;
revoke all on function public.mt_generate_application_short_id() from public;
revoke all on function public.mt_generate_intern_id() from public;
revoke all on function public.mt_mirror_ojt_application_intern_id() from public;
