-- =====================================================================
-- FindMyRoute: безпечна схема доступу. Запустіть у Supabase → SQL Editor.
-- Було: «будь-який authenticated = адмін» (небезпечно при відкритій реєстрації).
-- Стало: адмін = користувач із таблиці public.admins; аудит пише тільки БД.
-- =====================================================================

-- 1. Список адмінів (клієнти не мають до нього доступу)
create table if not exists public.admins (user_id uuid primary key references auth.users on delete cascade);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- 2. Права на таблиці
revoke all on public.routes, public.route_schedules, public.route_cities, public.audit_logs from anon, authenticated;
grant select on public.routes, public.route_schedules, public.route_cities to anon, authenticated;
grant insert, update, delete on public.routes, public.route_schedules, public.route_cities to authenticated;
grant select on public.audit_logs to authenticated;          -- запису з клієнта немає!
grant usage, select on all sequences in schema public to authenticated;

alter table public.routes enable row level security;
alter table public.route_schedules enable row level security;
alter table public.route_cities enable row level security;
alter table public.audit_logs enable row level security;

-- 3. Політики (старі видаляються)
do $$ declare p record; begin
  for p in select policyname, tablename from pg_policies
           where schemaname = 'public' and tablename in ('routes','route_schedules','route_cities','audit_logs')
  loop execute format('drop policy %I on public.%I', p.policyname, p.tablename); end loop;
end $$;

create policy routes_read  on public.routes for select to anon, authenticated using (is_active or public.is_admin());
create policy sched_read   on public.route_schedules for select to anon, authenticated
  using (public.is_admin() or exists (select 1 from public.routes r where r.id = route_id and r.is_active));
create policy cities_read  on public.route_cities for select to anon, authenticated
  using (public.is_admin() or exists (select 1 from public.routes r where r.id = route_id and r.is_active));

create policy routes_admin on public.routes for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy sched_admin  on public.route_schedules for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy cities_admin on public.route_cities for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy audit_read   on public.audit_logs for select to authenticated using (public.is_admin());

-- 4. Валідація на рівні БД (NOT VALID — не ламає старі дані)
alter table public.routes drop constraint if exists routes_chk;
alter table public.routes add constraint routes_chk check (
  route_number between 1 and 9999 and char_length(origin) between 1 and 100
  and char_length(coalesce(route_description, '')) <= 1000) not valid;
alter table public.route_cities drop constraint if exists cities_chk;
alter table public.route_cities add constraint cities_chk check (char_length(city_name) between 1 and 100) not valid;
alter table public.route_schedules drop constraint if exists sched_chk;
alter table public.route_schedules add constraint sched_chk check (char_length(warehouse) between 1 and 100) not valid;

-- 5. Серверний аудит (email береться з JWT — підробити з клієнта неможливо)
create or replace function public.log_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_logs (user_email, action, entity_type, entity_id, details)
  values (auth.jwt() ->> 'email', tg_op, tg_table_name,
          (to_jsonb(coalesce(new, old)) ->> 'id')::bigint, to_jsonb(coalesce(new, old)));
  return coalesce(new, old);
end $$;
revoke all on function public.log_change() from public, anon, authenticated;

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;

do $$ declare t text; begin
  foreach t in array array['routes','route_schedules','route_cities'] loop
    execute format('drop trigger if exists audit_%1$s on public.%1$s', t);
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$s for each row execute function public.log_change()', t);
  end loop;
  foreach t in array array['routes','route_schedules'] loop
    execute format('drop trigger if exists touch_%1$s on public.%1$s', t);
    execute format('create trigger touch_%1$s before update on public.%1$s for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- 6. ДОДАЙТЕ СЕБЕ АДМІНОМ (один раз, після створення користувача в Authentication):
-- insert into public.admins select id from auth.users where email = 'you@company.ua';
-- І вимкніть Authentication → Sign In → «Allow new users to sign up».
