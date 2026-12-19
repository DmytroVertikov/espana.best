-- Группы сотрудников и права доступа (применено миграцией access_roles, 2026-12-10).
-- Права проверяются в самой базе (RLS, права на колонки, триггер), интерфейс только прячет лишнее.

-- 1. Группы ------------------------------------------------------------------------------------
create table if not exists public.roles (
  id bigint generated always as identity primary key,
  name text not null unique,
  is_admin boolean not null default false,   -- полный доступ, управление правами; не редактируется
  perms jsonb not null default '{}'::jsonb,  -- {"clients":{"view":true,"add":true,"edit":true,"del":false}, ..., "cat":{"contacts":true,...}}
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.roles enable row level security;

insert into public.roles(name,is_admin,perms,sort_order) values
 ('Администратор',true,'{}',0),
 ('Сотрудник',false,'{
   "clients":{"view":true,"add":true,"edit":true,"del":false},
   "apps":{"view":true,"add":true,"edit":true,"del":false},
   "services":{"view":true,"add":true,"edit":true,"del":false},
   "notary":{"view":true,"add":true,"edit":true,"del":false},
   "commissions":{"view":false,"add":false,"edit":false,"del":false},
   "mediators":{"view":false,"add":false,"edit":false,"del":false},
   "dict":{"view":true,"add":false,"edit":false,"del":false},
   "cat":{"contacts":true,"personal":true,"bank":true,"residence":false,"docs":true}}',1),
 ('Только просмотр',false,'{
   "clients":{"view":true,"add":false,"edit":false,"del":false},
   "apps":{"view":false,"add":false,"edit":false,"del":false},
   "services":{"view":false,"add":false,"edit":false,"del":false},
   "notary":{"view":false,"add":false,"edit":false,"del":false},
   "commissions":{"view":false,"add":false,"edit":false,"del":false},
   "mediators":{"view":false,"add":false,"edit":false,"del":false},
   "dict":{"view":false,"add":false,"edit":false,"del":false},
   "cat":{"contacts":true,"personal":false,"bank":false,"residence":false,"docs":false}}',2)
on conflict (name) do nothing;

alter table public.staff add column if not exists role_id bigint references public.roles(id);
alter table public.staff add column if not exists name text;
alter table public.staff add column if not exists email text;
alter table public.staff add column if not exists active boolean not null default true;
update public.staff s set role_id = (select id from public.roles where name = case when s.role='admin' then 'Администратор' else 'Сотрудник' end)
 where role_id is null;
update public.staff s set email = u.email from auth.users u where u.id = s.user_id and s.email is null;
alter table public.staff alter column role_id set not null;

-- 2. Проверки прав -----------------------------------------------------------------------------
-- Отключённый сотрудник (active=false) не проходит ни одну проверку.
create or replace function public.is_staff() returns boolean language sql stable security definer set search_path=public as $$
  select exists (select 1 from staff s where s.user_id = auth.uid() and s.active);
$$;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path=public as $$
  select exists (select 1 from staff s join roles r on r.id=s.role_id where s.user_id = auth.uid() and s.active and r.is_admin);
$$;
-- can('clients','edit'): раздел + действие (view/add/edit/del)
create or replace function public.can(p_sec text, p_act text) returns boolean language sql stable security definer set search_path=public as $$
  select coalesce((select r.is_admin or coalesce((r.perms->p_sec->>p_act)::boolean,false)
                   from staff s join roles r on r.id=s.role_id where s.user_id=auth.uid() and s.active), false);
$$;
-- can_cat('personal'): категория данных клиента (contacts/personal/bank/residence/docs)
create or replace function public.can_cat(p_cat text) returns boolean language sql stable security definer set search_path=public as $$
  select coalesce((select r.is_admin or coalesce((r.perms->'cat'->>p_cat)::boolean,false)
                   from staff s join roles r on r.id=s.role_id where s.user_id=auth.uid() and s.active), false);
$$;
-- Права текущего пользователя для интерфейса
create or replace function public.my_access() returns jsonb language sql stable security definer set search_path=public as $$
  select jsonb_build_object('admin',r.is_admin,'role',r.name,'name',coalesce(s.name,s.email),'perms',r.perms)
  from staff s join roles r on r.id=s.role_id where s.user_id=auth.uid() and s.active;
$$;

-- 3. Клиенты: строки по правам раздела, колонки по категориям -----------------------------------
-- Напрямую из таблицы читаются только основные колонки; полная карточка через clients_list(), где
-- закрытые категории приходят пустыми.
-- права на колонки clients: см. шаг 7 в конце файла

drop policy if exists clients_staff_all on public.clients;
create policy clients_sel on public.clients for select to authenticated using ((select can('clients','view')));
create policy clients_ins on public.clients for insert to authenticated with check ((select can('clients','add')));
create policy clients_upd on public.clients for update to authenticated using ((select can('clients','edit'))) with check ((select can('clients','edit')));
create policy clients_del on public.clients for delete to authenticated using ((select can('clients','del')));

-- адрес клиента в своей стране (миграция clients_addr_home)
alter table public.clients add column if not exists addr_home text;

-- пол (миграция clients_sex)
alter table public.clients add column if not exists sex text;

-- семейное положение (миграция clients_marital_status)
alter table public.clients add column if not exists marital_status text;

-- вторая фамилия (миграция clients_second_last_name); категории нет, как у имени и фамилии
alter table public.clients add column if not exists second_last_name text;

-- банк и дополнительные счета (миграция clients_bank_accounts)
alter table public.clients add column if not exists bank_name text;
alter table public.clients add column if not exists more_accounts jsonb;

create or replace function public.clients_list() returns setof public.clients language plpgsql stable security definer set search_path=public as $$
declare r clients; c boolean; p boolean; b boolean; rs boolean;
begin
  if not can('clients','view') then return; end if;
  c:=can_cat('contacts'); p:=can_cat('personal'); b:=can_cat('bank'); rs:=can_cat('residence');
  for r in select * from clients order by case_no, member_no loop
    if not c then
      r.phone:=null; r.phone_wa:=null; r.phone_es:=null; r.phone_es_wa:=null; r.email:=null; r.address:=null; r.country:=null;
      r.addr_type:=null; r.addr_street:=null; r.addr_no:=null; r.addr_stair:=null; r.addr_floor:=null; r.addr_door:=null;
      r.addr_city:=null; r.addr_province:=null; r.addr_zip:=null; r.addr_home:=null;
    end if;
    if not p then
      r.passport_no:=null; r.passport_expires:=null; r.birth_date:=null; r.nie:=null; r.tax_id:=null; r.snils:=null;
      r.mother:=null; r.father:=null; r.birth_place:=null; r.sex:=null; r.marital_status:=null;
    end if;
    if not b then r.bank_account:=null; r.bank_name:=null; r.more_accounts:=null; end if;
    if not rs then r.residence_type:=null; r.residence_until:=null; r.residence_notify_stop:=null; end if;
    return next r;
  end loop;
end $$;
revoke all on function public.clients_list() from public, anon;
grant execute on function public.clients_list() to authenticated;

-- Закрытые категории нельзя ни записать, ни затереть: при изменении остаются прежние значения,
-- при создании пустые. Запросы без пользователя (SQL Editor, отчёт) не трогаются.
create or replace function public.clients_guard() returns trigger language plpgsql security definer set search_path=public as $$
declare ins boolean := tg_op='INSERT';
begin
  if auth.uid() is null then return new; end if;
  if not can_cat('contacts') then
    new.phone:=case when ins then null else old.phone end; new.phone_wa:=case when ins then false else old.phone_wa end;
    new.phone_es:=case when ins then null else old.phone_es end; new.phone_es_wa:=case when ins then false else old.phone_es_wa end;
    new.email:=case when ins then null else old.email end; new.address:=case when ins then null else old.address end;
    new.country:=case when ins then null else old.country end;
    new.addr_type:=case when ins then null else old.addr_type end; new.addr_street:=case when ins then null else old.addr_street end;
    new.addr_no:=case when ins then null else old.addr_no end; new.addr_stair:=case when ins then null else old.addr_stair end;
    new.addr_floor:=case when ins then null else old.addr_floor end; new.addr_door:=case when ins then null else old.addr_door end;
    new.addr_city:=case when ins then null else old.addr_city end; new.addr_province:=case when ins then null else old.addr_province end;
    new.addr_zip:=case when ins then null else old.addr_zip end;
    new.addr_home:=case when ins then null else old.addr_home end;
  end if;
  if not can_cat('personal') then
    new.passport_no:=case when ins then null else old.passport_no end; new.passport_expires:=case when ins then null else old.passport_expires end;
    new.birth_date:=case when ins then null else old.birth_date end; new.nie:=case when ins then null else old.nie end;
    new.tax_id:=case when ins then null else old.tax_id end; new.snils:=case when ins then null else old.snils end;
    new.mother:=case when ins then null else old.mother end; new.father:=case when ins then null else old.father end;
    new.birth_place:=case when ins then null else old.birth_place end;
    new.sex:=case when ins then null else old.sex end;
    new.marital_status:=case when ins then null else old.marital_status end;
  end if;
  if not can_cat('bank') then
    new.bank_account:=case when ins then null else old.bank_account end;
    new.bank_name:=case when ins then null else old.bank_name end;
    new.more_accounts:=case when ins then null else old.more_accounts end;
  end if;
  if not can_cat('residence') then
    new.residence_type:=case when ins then null else old.residence_type end;
    new.residence_until:=case when ins then null else old.residence_until end;
    new.residence_notify_stop:=case when ins then null else old.residence_notify_stop end;
  end if;
  return new;
end $$;
drop trigger if exists clients_guard on public.clients;
create trigger clients_guard before insert or update on public.clients for each row execute function public.clients_guard();

-- Переименование резиденции в справочнике переносится в карточки (раньше это делал браузер).
create or replace function public.residence_types_rename() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.name is distinct from old.name then update clients set residence_type=new.name where residence_type=old.name; end if;
  return new;
end $$;
drop trigger if exists residence_types_rename on public.residence_types;
create trigger residence_types_rename after update on public.residence_types for each row execute function public.residence_types_rename();

create or replace function public.case_insurances(p_case integer)
 returns table(commission_id bigint, member_no integer, product text, company text, deal_date date, until date, notify_stop date)
 language sql stable security definer set search_path to 'public' as $$
  select c.id, c.member_no, c.product, coalesce(cc.name, '№' || cc.number::text), c.deal_date, ci.until, ci.notify_stop
  from commissions c
  left join commission_companies cc on cc.id = c.company_id
  left join client_insurances ci on ci.commission_id = c.id
  where can('clients','view') and can_cat('residence') and c.case_no = p_case and c.product in ('health','home','life','car')
  order by c.member_no, c.deal_date nulls last, c.id
$$;

-- 4. Остальные таблицы -------------------------------------------------------------------------
-- Политики по разделу: select=view, insert=add, update=edit, delete=del.
do $$
declare t record;
begin
  for t in select * from (values
    ('applications','apps'),('application_requests','apps'),('application_mediator','mediators'),
    ('client_payments','services'),
    ('commissions','commissions'),('commission_companies','commissions'),('commission_rates','commissions'),
    ('mediators','mediators'),('mediator_commissions','mediators')) v(tbl,sec)
  loop
    execute (select string_agg(format('drop policy if exists %I on public.%I;', polname, t.tbl), ' ')
             from pg_policy where polrelid = ('public.'||t.tbl)::regclass);
    execute format('create policy %I on public.%I for select to authenticated using ((select can(%L,''view'')))', t.tbl||'_sel', t.tbl, t.sec);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select can(%L,''add'')))', t.tbl||'_ins', t.tbl, t.sec);
    execute format('create policy %I on public.%I for update to authenticated using ((select can(%L,''edit''))) with check ((select can(%L,''edit'')))', t.tbl||'_upd', t.tbl, t.sec, t.sec);
    execute format('create policy %I on public.%I for delete to authenticated using ((select can(%L,''del'')))', t.tbl||'_del', t.tbl, t.sec);
  end loop;
end $$;
-- Дозапрос внутри своей подачи сотрудник с правом «изменение» добавляет и убирает как часть подачи.
drop policy if exists application_requests_ins on public.application_requests;
drop policy if exists application_requests_del on public.application_requests;
create policy application_requests_ins on public.application_requests for insert to authenticated with check ((select can('apps','add') or can('apps','edit')));
create policy application_requests_del on public.application_requests for delete to authenticated using ((select can('apps','edit')));
-- доплаты и возвраты добавляются при изменении «Услуг»
drop policy if exists client_payments_ins on public.client_payments;
create policy client_payments_ins on public.client_payments for insert to authenticated with check ((select can('services','add') or can('services','edit')));

-- Суммы услуг и переводов: раздел определяется по колонке прайса.
drop policy if exists client_amounts_staff on public.client_amounts;
create policy client_amounts_sel on public.client_amounts for select to authenticated
  using (case when item_id is null then (can('services','view')) else exists(select 1 from price_items p where p.id=item_id and (can(p.section,'view'))) end);
create policy client_amounts_ins on public.client_amounts for insert to authenticated
  with check (case when item_id is null then (can('services','add') or can('services','edit')) else exists(select 1 from price_items p where p.id=item_id and (can(p.section,'add') or can(p.section,'edit'))) end);
create policy client_amounts_upd on public.client_amounts for update to authenticated
  using (case when item_id is null then (can('services','edit')) else exists(select 1 from price_items p where p.id=item_id and (can(p.section,'edit'))) end)
  with check (case when item_id is null then (can('services','edit')) else exists(select 1 from price_items p where p.id=item_id and (can(p.section,'edit'))) end);
create policy client_amounts_del on public.client_amounts for delete to authenticated
  using (case when item_id is null then (can('services','del') or can('services','edit')) else exists(select 1 from price_items p where p.id=item_id and (can(p.section,'del') or can(p.section,'edit'))) end);

drop policy if exists client_billing_staff on public.client_billing;
create policy client_billing_sel on public.client_billing for select to authenticated using ((select can('services','view') or can('notary','view')));
create policy client_billing_ins on public.client_billing for insert to authenticated with check ((select can('services','edit') or can('notary','edit') or can('services','add') or can('notary','add')));
create policy client_billing_upd on public.client_billing for update to authenticated using ((select can('services','edit') or can('notary','edit'))) with check ((select can('services','edit') or can('notary','edit')));

drop policy if exists client_insurances_staff on public.client_insurances;
create policy client_insurances_sel on public.client_insurances for select to authenticated using ((select can_cat('residence') or can('commissions','view')));
create policy client_insurances_ins on public.client_insurances for insert to authenticated
  with check ((select (can('clients','edit') and can_cat('residence')) or can('commissions','edit')));
create policy client_insurances_upd on public.client_insurances for update to authenticated
  using ((select (can('clients','edit') and can_cat('residence')) or can('commissions','edit')))
  with check ((select (can('clients','edit') and can_cat('residence')) or can('commissions','edit')));
create policy client_insurances_del on public.client_insurances for delete to authenticated using ((select can('commissions','del')));

-- Справочник: читают все сотрудники, меняют по правам раздела «Справочник».
do $$
declare t text;
begin
  foreach t in array array['services','holidays','residence_types'] loop
    execute (select string_agg(format('drop policy if exists %I on public.%I;', polname, t), ' ') from pg_policy where polrelid=('public.'||t)::regclass);
    execute format('create policy %I on public.%I for select to authenticated using ((select is_staff()))', t||'_sel', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select can(''dict'',''add'')))', t||'_ins', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select can(''dict'',''edit''))) with check ((select can(''dict'',''edit'')))', t||'_upd', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select can(''dict'',''del'')))', t||'_del', t);
  end loop;
end $$;
-- Прайс (колонки «Услуг» и «Переводов»): видят те, кому открыт раздел, меняет администратор.
drop policy if exists price_items_read on public.price_items;
create policy price_items_read on public.price_items for select to authenticated using ((select can('services','view') or can('notary','view') or is_admin()));

-- Лишние права anon (вход без логина ничего не должен видеть) и TRUNCATE.
revoke all on public.client_amounts, public.client_billing, public.client_insurances, public.client_payments,
  public.price_items, public.residence_types from anon;
revoke truncate, trigger, references on public.client_amounts, public.client_billing, public.client_insurances,
  public.client_payments, public.price_items, public.residence_types, public.clients from authenticated;

-- 5. Запросы сотрудников администратору ----------------------------------------------------------
create table if not exists public.change_requests (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('delete','fix')),          -- удалить / исправить
  section text not null,                                         -- clients, apps, services, ...
  record_id bigint,                                              -- id записи (у клиентов — clients.id)
  record_label text,                                             -- что это: «5.1 IVAN IVANOV», «Подача: …»
  note text,                                                     -- что и почему
  status text not null default 'open' check (status in ('open','done','rejected')),
  admin_note text,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  resolved_by uuid references auth.users(id),
  resolved_at timestamptz
);
alter table public.change_requests enable row level security;
grant select, insert, update on public.change_requests to authenticated;
create policy change_requests_sel on public.change_requests for select to authenticated using (created_by = (select auth.uid()) or (select is_admin()));
create policy change_requests_ins on public.change_requests for insert to authenticated
  with check (created_by = (select auth.uid()) and status='open' and (select is_staff()));
create policy change_requests_upd on public.change_requests for update to authenticated using ((select is_admin())) with check ((select is_admin()));

-- 6. Управление группами и сотрудниками (только администратор) -----------------------------------
grant select on public.roles to authenticated;
create policy roles_sel on public.roles for select to authenticated using ((select is_staff()));

drop policy if exists staff_read_own on public.staff;
create policy staff_sel on public.staff for select to authenticated using (user_id = (select auth.uid()) or (select is_admin()));

create or replace function public.role_save(p_id bigint, p_name text, p_perms jsonb) returns bigint
language plpgsql security definer set search_path=public as $$
declare v bigint;
begin
  if not is_admin() then raise exception 'Только администратор может менять группы'; end if;
  if coalesce(trim(p_name),'')='' then raise exception 'Укажите название группы'; end if;
  if p_id is null then
    insert into roles(name,perms,sort_order) values (trim(p_name),coalesce(p_perms,'{}'),(select coalesce(max(sort_order),0)+1 from roles)) returning id into v;
  else
    if (select is_admin from roles where id=p_id) then raise exception 'Группу «Администратор» изменить нельзя'; end if;
    update roles set name=trim(p_name), perms=coalesce(p_perms,'{}') where id=p_id returning id into v;
  end if;
  return v;
end $$;

create or replace function public.role_delete(p_id bigint) returns void
language plpgsql security definer set search_path=public as $$
begin
  if not is_admin() then raise exception 'Только администратор может менять группы'; end if;
  if (select is_admin from roles where id=p_id) then raise exception 'Группу «Администратор» удалить нельзя'; end if;
  if exists(select 1 from staff where role_id=p_id) then raise exception 'В группе есть сотрудники, сначала переведите их в другую группу'; end if;
  delete from roles where id=p_id;
end $$;

create or replace function public.staff_update(p_user uuid, p_role bigint, p_name text, p_active boolean) returns void
language plpgsql security definer set search_path=public as $$
begin
  if not is_admin() then raise exception 'Только администратор может менять права сотрудников'; end if;
  if p_user = auth.uid() and (not coalesce(p_active,true) or not (select is_admin from roles where id=p_role)) then
    raise exception 'Нельзя снять права администратора с самого себя';
  end if;
  update staff set role_id=p_role, name=nullif(trim(p_name),''), active=coalesce(p_active,true) where user_id=p_user;
end $$;

create or replace function public.staff_list() returns table(user_id uuid, email text, name text, role_id bigint, active boolean, created_at timestamptz, last_sign_in timestamptz)
language sql stable security definer set search_path=public as $$
  select s.user_id, coalesce(s.email,u.email), s.name, s.role_id, s.active, s.created_at, u.last_sign_in_at
  from staff s left join auth.users u on u.id=s.user_id
  where is_admin() order by s.created_at
$$;

create or replace function public.request_resolve(p_id bigint, p_status text, p_note text) returns void
language plpgsql security definer set search_path=public as $$
begin
  if not is_admin() then raise exception 'Только администратор'; end if;
  update change_requests set status=p_status, admin_note=nullif(trim(p_note),''), resolved_by=auth.uid(), resolved_at=now() where id=p_id;
end $$;

-- запросы с именами авторов для администратора
create or replace function public.requests_list() returns table(id bigint, kind text, section text, record_id bigint, record_label text, note text, status text,
  admin_note text, created_at timestamptz, resolved_at timestamptz, author text, mine boolean)
language sql stable security definer set search_path=public as $$
  select r.id, r.kind, r.section, r.record_id, r.record_label, r.note, r.status, r.admin_note, r.created_at, r.resolved_at,
         coalesce(s.name, s.email, u.email), r.created_by = auth.uid()
  from change_requests r left join staff s on s.user_id=r.created_by left join auth.users u on u.id=r.created_by
  where is_admin() or r.created_by = auth.uid()
  order by (r.status='open') desc, r.created_at desc
  limit 300
$$;

revoke all on function public.role_save(bigint,text,jsonb), public.role_delete(bigint), public.staff_update(uuid,bigint,text,boolean),
  public.staff_list(), public.request_resolve(bigint,text,text), public.requests_list(), public.my_access(),
  public.can(text,text), public.can_cat(text) from public, anon;
grant execute on function public.role_save(bigint,text,jsonb), public.role_delete(bigint), public.staff_update(uuid,bigint,text,boolean),
  public.staff_list(), public.request_resolve(bigint,text,text), public.requests_list(), public.my_access(),
  public.can(text,text), public.can_cat(text) to authenticated;

-- 7. Включается вместе с новым интерфейсом (миграция access_roles_switch) --------------------------
revoke select, insert, update on public.clients from authenticated;
revoke all on public.clients from anon;
grant select (id, first_name, last_name, case_no, member_no, people_count, children_count, created_at, updated_at)
  on public.clients to authenticated;
grant insert, update, delete on public.clients to authenticated;

-- старое поле роли больше не используется
alter table public.staff drop column if exists role;

-- функция staff-admin (Edge Function) работает под service_role: ей нужны права на эти таблицы
grant select, insert on public.staff to service_role;
grant select on public.roles to service_role;
-- триггерные функции не вызываются через API
revoke execute on function public.clients_guard(), public.residence_types_rename() from public, anon, authenticated;


-- 5. История обращений (миграция client_history, 2026-12-11)
-- Таблица client_history (case_no, kind, happened_on, topics[], comment, summary, prices, next_steps, follow_up_on, done, source,
-- author_*): политики по can('clients', ...) и категории can_cat('history'); автор и время ставит триггер client_history_stamp.
