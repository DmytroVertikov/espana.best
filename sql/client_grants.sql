-- Временный доступ сотрудников к конкретным клиентам (миграция client_grants, 2026-12-19).
-- Группа с флагом perms.scope = 'granted' видит и меняет только тех клиентов (семьи, case_no), к которым администратор
-- выдал доступ, пока срок доступа не истёк. Проверка в самой базе: RESTRICTIVE-политики сужают уже существующие права
-- раздела (can()), поэтому их менять не нужно. Администратор и группы без флага работают как раньше.

-- 1. Выданные доступы ------------------------------------------------------------------------------
create table if not exists public.client_grants (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,   -- кому выдан
  case_no integer not null,                                              -- какой клиент (вся семья дела)
  expires_at timestamptz not null,                                       -- до какого момента
  note text,
  granted_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now(),
  revoked_at timestamptz,                                                -- отозван досрочно
  revoked_by uuid references auth.users(id)
);
create index if not exists client_grants_user_idx on public.client_grants(user_id, case_no);
alter table public.client_grants enable row level security;               -- политик нет: всё через функции ниже
revoke all on public.client_grants from anon, authenticated;

-- 2. Проверки ------------------------------------------------------------------------------------------
-- Ограничен ли текущий сотрудник выданными доступами (группа с perms.scope='granted', не администратор)
create or replace function public.scoped() returns boolean language sql stable security definer set search_path=public as $$
  select coalesce((select not r.is_admin and coalesce(r.perms->>'scope','')='granted'
                   from staff s join roles r on r.id=s.role_id where s.user_id=auth.uid() and s.active), false);
$$;
-- Есть ли у текущего пользователя доступ к делу: без ограничения всегда да, иначе нужен действующий доступ
create or replace function public.can_case(p_case integer) returns boolean language sql stable security definer set search_path=public as $$
  select not scoped() or exists (select 1 from client_grants g
    where g.user_id=auth.uid() and g.case_no=p_case and g.revoked_at is null and g.expires_at>now());
$$;
create or replace function public.can_client(p_client bigint) returns boolean language sql stable security definer set search_path=public as $$
  select not scoped() or exists (select 1 from clients c where c.id=p_client and can_case(c.case_no));
$$;
create or replace function public.can_app(p_app bigint) returns boolean language sql stable security definer set search_path=public as $$
  select not scoped() or exists (select 1 from applications a where a.id=p_app and can_client(a.client_id));
$$;
create or replace function public.can_comm(p_comm bigint) returns boolean language sql stable security definer set search_path=public as $$
  select not scoped() or exists (select 1 from commissions c where c.id=p_comm and can_case(c.case_no));
$$;

-- 3. Сужающие политики (AND к существующим) ---------------------------------------------------------------
do $$
declare t record;
begin
  for t in select * from (values
    ('clients','can_case(case_no)'),
    ('client_history','can_case(case_no)'),
    ('commissions','can_case(case_no)'),
    ('mediator_commissions','can_case(case_no)'),
    ('applications','can_client(client_id)'),
    ('client_amounts','can_client(client_id)'),
    ('client_billing','can_client(client_id)'),
    ('client_payments','can_client(client_id)'),
    ('application_requests','can_app(application_id)'),
    ('application_mediator','can_app(application_id)'),
    ('client_insurances','can_comm(commission_id)')) v(tbl,expr)
  loop
    execute format('drop policy if exists %I on public.%I', t.tbl||'_scope', t.tbl);
    execute format('create policy %I on public.%I as restrictive for all to authenticated using (%s) with check (%s)',
                   t.tbl||'_scope', t.tbl, t.expr, t.expr);
  end loop;
end $$;

-- 4. Функции, которые отдают данные клиентов в обход RLS -----------------------------------------------------
create or replace function public.clients_list() returns setof public.clients language plpgsql stable security definer set search_path=public as $$
declare r clients; c boolean; p boolean; b boolean; rs boolean;
begin
  if not can('clients','view') then return; end if;
  c:=can_cat('contacts'); p:=can_cat('personal'); b:=can_cat('bank'); rs:=can_cat('residence');
  for r in select * from clients order by case_no, member_no loop
    if not can_case(r.case_no) then continue; end if;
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

create or replace function public.case_insurances(p_case integer)
 returns table(commission_id bigint, member_no integer, product text, company text, deal_date date, until date, notify_stop date)
 language sql stable security definer set search_path to 'public' as $$
  select c.id, c.member_no, c.product, coalesce(cc.name, '№' || cc.number::text), c.deal_date, ci.until, ci.notify_stop
  from commissions c
  left join commission_companies cc on cc.id = c.company_id
  left join client_insurances ci on ci.commission_id = c.id
  where can('clients','view') and can_cat('residence') and can_case(p_case) and c.case_no = p_case and c.product in ('health','home','life','car')
  order by c.member_no, c.deal_date nulls last, c.id
$$;

-- Права для интерфейса: флаг ограничения и действующие доступы текущего сотрудника
create or replace function public.my_access() returns jsonb language sql stable security definer set search_path=public as $$
  select jsonb_build_object('admin',r.is_admin,'role',r.name,'name',coalesce(s.name,s.email),'perms',r.perms,
                            'scoped',(not r.is_admin and coalesce(r.perms->>'scope','')='granted'))
  from staff s join roles r on r.id=s.role_id where s.user_id=auth.uid() and s.active;
$$;
-- (с комментарием администратора: сотрудник видит его в карточке клиента; миграция my_grants_note)
drop function if exists public.my_grants();
create or replace function public.my_grants() returns table(case_no integer, expires_at timestamptz, note text)
language sql stable security definer set search_path=public as $$
  select distinct on (g.case_no) g.case_no, g.expires_at, g.note from client_grants g
  where g.user_id=auth.uid() and g.revoked_at is null and g.expires_at>now()
  order by g.case_no, g.expires_at desc, g.id desc
$$;

-- 5. Управление доступами (только администратор) --------------------------------------------------------------
create or replace function public.grant_clients(p_user uuid, p_cases integer[], p_expires timestamptz, p_note text default null)
returns integer language plpgsql security definer set search_path=public as $$
declare n integer := 0; cn integer;
begin
  if not is_admin() then raise exception 'Только администратор может выдавать доступ'; end if;
  if p_expires is null or p_expires <= now() then raise exception 'Срок доступа должен быть в будущем'; end if;
  if not exists (select 1 from staff where user_id=p_user and active) then raise exception 'Сотрудник не найден или отключён'; end if;
  foreach cn in array coalesce(p_cases,'{}') loop
    if not exists (select 1 from clients where case_no=cn) then continue; end if;
    -- у сотрудника по этому клиенту остаётся один действующий доступ: прежний заменяется новым сроком
    update client_grants set revoked_at=now(), revoked_by=auth.uid()
      where user_id=p_user and case_no=cn and revoked_at is null and expires_at>now();
    insert into client_grants(user_id,case_no,expires_at,note) values (p_user,cn,p_expires,nullif(trim(p_note),''));
    n := n+1;
  end loop;
  return n;
end $$;

create or replace function public.grant_revoke(p_id bigint) returns void language plpgsql security definer set search_path=public as $$
begin
  if not is_admin() then raise exception 'Только администратор'; end if;
  update client_grants set revoked_at=now(), revoked_by=auth.uid() where id=p_id and revoked_at is null and expires_at>now();
end $$;

-- Список для администратора: действующие и недавно закончившиеся (за 30 дней)
create or replace function public.grants_list(p_case integer default null)
returns table(id bigint, user_id uuid, staff_name text, case_no integer, client_name text, expires_at timestamptz,
              created_at timestamptz, revoked_at timestamptz, note text, active boolean)
language sql stable security definer set search_path=public as $$
  select g.id, g.user_id, coalesce(s.name,s.email), g.case_no,
         (select string_agg(trim(coalesce(c.first_name,'')||' '||coalesce(c.last_name,'')), ', ' order by c.member_no) from clients c where c.case_no=g.case_no),
         g.expires_at, g.created_at, g.revoked_at, g.note,
         (g.revoked_at is null and g.expires_at>now())
  from client_grants g left join staff s on s.user_id=g.user_id
  where is_admin() and (p_case is null or g.case_no=p_case)
    and (g.expires_at>now() - interval '30 days')
  order by (g.revoked_at is null and g.expires_at>now()) desc, g.expires_at desc
  limit 500
$$;

revoke all on function public.scoped(), public.can_case(integer), public.can_client(bigint), public.can_app(bigint), public.can_comm(bigint),
  public.my_grants(), public.grant_clients(uuid,integer[],timestamptz,text), public.grant_revoke(bigint), public.grants_list(integer)
  from public, anon;
grant execute on function public.scoped(), public.can_case(integer), public.can_client(bigint), public.can_app(bigint), public.can_comm(bigint),
  public.my_grants(), public.grant_clients(uuid,integer[],timestamptz,text), public.grant_revoke(bigint), public.grants_list(integer)
  to authenticated;

-- 6. Связи с auth.users без блокировки (миграция staff_delete_fks; удаление сотрудника из CRM убрано, остаётся для ручной очистки)
-- Запросы администратору и записи о том, кто выдал или отозвал доступ, остаются, автор становится пустым.
alter table public.change_requests alter column created_by drop not null;
alter table public.change_requests drop constraint change_requests_created_by_fkey,
  add constraint change_requests_created_by_fkey foreign key (created_by) references auth.users(id) on delete set null;
alter table public.change_requests drop constraint change_requests_resolved_by_fkey,
  add constraint change_requests_resolved_by_fkey foreign key (resolved_by) references auth.users(id) on delete set null;
alter table public.client_grants drop constraint client_grants_revoked_by_fkey,
  add constraint client_grants_revoked_by_fkey foreign key (revoked_by) references auth.users(id) on delete set null;
alter table public.client_grants drop constraint client_grants_granted_by_fkey,
  add constraint client_grants_granted_by_fkey foreign key (granted_by) references auth.users(id) on delete set null;

-- 7. Категория данных «Страховки и уведомления» отдельно от «Резиденция» (миграция cat_notices, 2026-12-19)
-- cat.notices управляет блоком страховок (client_insurances, case_insurances) и показом уведомлений; у группы «Сотрудник»:
-- residence = true (вид и срок резиденции видны), notices = false. У остальных групп notices = прежнее значение residence.
