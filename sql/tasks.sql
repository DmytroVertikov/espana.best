-- Задачи сотрудникам со сроками и контролем исполнения (миграция staff_tasks, 2026-12-20).
-- Администратор ставит задачу (кому, что, срок, приоритет, необязательно клиент), сотрудник берёт в работу и сдаёт
-- «на проверку» с отчётом, администратор принимает или возвращает с замечанием. Просрочка считается по сроку.
-- Клиентов у задачи может быть несколько (case_nos; миграция task_many_clients заменила прежний один case_no).
-- Всё идёт через функции: напрямую таблицы не читаются. Сотрудник видит только свои задачи, администратор все.

create table if not exists public.staff_tasks (
  id bigint generated always as identity primary key,
  title text not null,
  description text,
  assignee uuid references auth.users(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  case_nos integer[] not null default '{}',              -- клиенты (номера дел), если задача про них; можно несколько
  priority text not null default 'normal' check (priority in ('normal','high')),
  due_at timestamptz,                                    -- срок (без срока тоже можно)
  status text not null default 'open' check (status in ('open','in_progress','review','done','cancelled')),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  submitted_at timestamptz,                              -- сдана на проверку
  closed_at timestamptz,                                 -- принята или отменена
  result text,                                           -- отчёт сотрудника
  admin_note text,                                       -- замечание администратора при возврате
  notified_at timestamptz                                -- когда последний раз напоминали в Telegram
);
create index if not exists staff_tasks_assignee_idx on public.staff_tasks(assignee, status);
create index if not exists staff_tasks_due_idx on public.staff_tasks(due_at) where status in ('open','in_progress','review');
alter table public.staff_tasks enable row level security;       -- политик нет: всё через функции
revoke all on public.staff_tasks from anon, authenticated;

create table if not exists public.task_events (
  id bigint generated always as identity primary key,
  task_id bigint not null references public.staff_tasks(id) on delete cascade,
  at timestamptz not null default now(),
  user_id uuid references auth.users(id) on delete set null,
  user_name text,
  kind text not null,         -- created, edited, started, submitted, accepted, returned, cancelled, reopened, comment
  text text
);
create index if not exists task_events_task_idx on public.task_events(task_id, at);
alter table public.task_events enable row level security;
revoke all on public.task_events from anon, authenticated;

create or replace function public._task_ev(p_task bigint, p_kind text, p_text text) returns void
language plpgsql security definer set search_path=public as $$
begin
  insert into task_events(task_id,user_id,user_name,kind,text)
  values (p_task, auth.uid(), (select coalesce(s.name,s.email) from staff s where s.user_id=auth.uid()), p_kind, nullif(trim(coalesce(p_text,'')),''));
end $$;

-- Список: администратор видит все задачи, сотрудник свои. Клиенты показываются, только если у читающего есть к ним доступ
-- (иначе в списке пустая запись без номера и имени).
create or replace function public.tasks_list() returns table(
  id bigint, title text, description text, assignee uuid, assignee_name text, created_by uuid, creator_name text,
  clients jsonb, priority text, due_at timestamptz, status text, created_at timestamptz,
  started_at timestamptz, submitted_at timestamptz, closed_at timestamptz, result text, admin_note text, events jsonb)
language sql stable security definer set search_path=public as $$
  select t.id, t.title, t.description, t.assignee, coalesce(a.name,a.email), t.created_by, coalesce(c.name,c.email),
         coalesce((select jsonb_agg(
                     case when is_admin() or (can('clients','view') and can_case(cn))
                          then jsonb_build_object('case_no', cn, 'name',
                                 (select string_agg(trim(coalesce(cl.first_name,'')||' '||coalesce(cl.last_name,'')), ', ' order by cl.member_no) from clients cl where cl.case_no=cn))
                               -- администратору: есть ли у исполнителя доступ к этому клиенту (иначе интерфейс предлагает выдать)
                               || case when is_admin() then jsonb_build_object('access', coalesce(
                                    (select r.is_admin or (coalesce((r.perms->'clients'->>'view')::boolean,false)
                                        and (coalesce(r.perms->>'scope','')<>'granted'
                                             or exists (select 1 from client_grants g where g.user_id=t.assignee and g.case_no=cn and g.revoked_at is null and g.expires_at>now())))
                                     from staff s2 join roles r on r.id=s2.role_id where s2.user_id=t.assignee), false)) else '{}'::jsonb end
                          else jsonb_build_object('case_no', null, 'name', null) end
                     order by ord)
                   from unnest(t.case_nos) with ordinality as u(cn, ord)), '[]'::jsonb),
         t.priority, t.due_at, t.status, t.created_at, t.started_at, t.submitted_at, t.closed_at, t.result, t.admin_note,
         coalesce((select jsonb_agg(jsonb_build_object('at',e.at,'who',e.user_name,'kind',e.kind,'text',e.text) order by e.at, e.id)
                   from task_events e where e.task_id=t.id),'[]'::jsonb)
  from staff_tasks t
  left join staff a on a.user_id=t.assignee
  left join staff c on c.user_id=t.created_by
  where is_staff() and (is_admin() or t.assignee=auth.uid())
    and (t.status in ('open','in_progress','review') or t.closed_at > now() - interval '60 days')
  order by (t.status in ('done','cancelled')), t.due_at nulls last, t.id
$$;

-- Создать или изменить задачу (только администратор). Смена срока, исполнителя, текста пишется в историю.
create or replace function public.task_save(p_id bigint, p_title text, p_desc text, p_assignee uuid, p_cases integer[], p_priority text, p_due timestamptz)
returns bigint language plpgsql security definer set search_path=public as $$
declare t staff_tasks; nid bigint; ch text[] := '{}'; cs integer[];
begin
  if not is_admin() then raise exception 'Задачи ставит только администратор'; end if;
  if coalesce(trim(p_title),'')='' then raise exception 'Укажите, что нужно сделать'; end if;
  if not exists (select 1 from staff where user_id=p_assignee and active) then raise exception 'Исполнитель не найден или отключён'; end if;
  select coalesce(array_agg(x order by o), '{}') into cs from (select distinct on (x) x, o from unnest(coalesce(p_cases,'{}')) with ordinality as u(x,o) order by x, o) d;
  if exists (select 1 from unnest(cs) x where not exists (select 1 from clients where case_no=x)) then raise exception 'Клиент не найден'; end if;
  if p_id is null then
    insert into staff_tasks(title,description,assignee,case_nos,priority,due_at)
    values (trim(p_title), nullif(trim(coalesce(p_desc,'')),''), p_assignee, cs, coalesce(nullif(p_priority,''),'normal'), p_due) returning id into nid;
    perform _task_ev(nid,'created',null);
    return nid;
  end if;
  select * into t from staff_tasks where id=p_id;
  if t.id is null then raise exception 'Задача не найдена'; end if;
  if t.status in ('done','cancelled') then raise exception 'Закрытую задачу не изменить: верните её в работу'; end if;
  if t.due_at is distinct from p_due then ch := ch || ('срок: '||coalesce(to_char(t.due_at at time zone 'Europe/Madrid','DD.MM.YYYY HH24:MI'),'без срока')||' → '||coalesce(to_char(p_due at time zone 'Europe/Madrid','DD.MM.YYYY HH24:MI'),'без срока')); end if;
  if t.assignee is distinct from p_assignee then ch := ch || ('исполнитель: '||coalesce((select coalesce(name,email) from staff where user_id=t.assignee),'—')||' → '||(select coalesce(name,email) from staff where user_id=p_assignee)); end if;
  if t.title is distinct from trim(p_title) then ch := ch || 'название'; end if;
  if t.description is distinct from nullif(trim(coalesce(p_desc,'')),'') then ch := ch || 'описание'; end if;
  if t.priority is distinct from coalesce(nullif(p_priority,''),'normal') then ch := ch || 'приоритет'; end if;
  if t.case_nos is distinct from cs then ch := ch || 'клиенты'; end if;
  update staff_tasks set title=trim(p_title), description=nullif(trim(coalesce(p_desc,'')),''), assignee=p_assignee, case_nos=cs,
         priority=coalesce(nullif(p_priority,''),'normal'), due_at=p_due,
         notified_at = case when due_at is distinct from p_due or assignee is distinct from p_assignee then null else notified_at end
   where id=p_id;
  if array_length(ch,1) > 0 then perform _task_ev(p_id,'edited',array_to_string(ch,'; ')); end if;
  return p_id;
end $$;

-- Действия над задачей.
--   сотрудник (исполнитель): start (взять в работу), submit (сдать на проверку, отчёт в p_text), comment
--   администратор: accept (принять), return (вернуть с замечанием, p_text обязателен), cancel, reopen (из закрытой), comment
-- Администратор, поставивший задачу себе, закрывает её сам (submit сразу закрывает).
create or replace function public.task_action(p_id bigint, p_action text, p_text text default null)
returns void language plpgsql security definer set search_path=public as $$
declare t staff_tasks; adm boolean := is_admin(); mine boolean;
begin
  if not is_staff() then raise exception 'Нет доступа'; end if;
  select * into t from staff_tasks where id=p_id;
  if t.id is null then raise exception 'Задача не найдена'; end if;
  mine := t.assignee = auth.uid();
  if not adm and not mine then raise exception 'Это чужая задача'; end if;

  if p_action = 'comment' then
    if coalesce(trim(p_text),'')='' then raise exception 'Напишите комментарий'; end if;
    perform _task_ev(p_id,'comment',p_text);
  elsif p_action = 'start' then
    if not mine then raise exception 'Взять в работу может только исполнитель'; end if;
    if t.status <> 'open' then raise exception 'Задача уже в работе или закрыта'; end if;
    update staff_tasks set status='in_progress', started_at=coalesce(started_at,now()) where id=p_id;
    perform _task_ev(p_id,'started',null);
  elsif p_action = 'submit' then
    if not mine then raise exception 'Сдать задачу может только исполнитель'; end if;
    if t.status not in ('open','in_progress') then raise exception 'Задача уже сдана или закрыта'; end if;
    if adm then
      update staff_tasks set status='done', started_at=coalesce(started_at,now()), submitted_at=now(), closed_at=now(), result=nullif(trim(coalesce(p_text,'')),'') where id=p_id;
      perform _task_ev(p_id,'accepted',p_text);
    else
      update staff_tasks set status='review', started_at=coalesce(started_at,now()), submitted_at=now(), result=nullif(trim(coalesce(p_text,'')),''), admin_note=null where id=p_id;
      perform _task_ev(p_id,'submitted',p_text);
    end if;
  elsif p_action = 'accept' then
    if not adm then raise exception 'Принимает только администратор'; end if;
    if t.status <> 'review' then raise exception 'Принять можно только сданную задачу'; end if;
    update staff_tasks set status='done', closed_at=now() where id=p_id;
    perform _task_ev(p_id,'accepted',p_text);
  elsif p_action = 'return' then
    if not adm then raise exception 'Возвращает только администратор'; end if;
    if t.status <> 'review' then raise exception 'Вернуть можно только сданную задачу'; end if;
    if coalesce(trim(p_text),'')='' then raise exception 'Напишите, что нужно доделать'; end if;
    update staff_tasks set status='in_progress', admin_note=trim(p_text), notified_at=null where id=p_id;
    perform _task_ev(p_id,'returned',p_text);
  elsif p_action = 'cancel' then
    if not adm then raise exception 'Отменяет только администратор'; end if;
    if t.status in ('done','cancelled') then raise exception 'Задача уже закрыта'; end if;
    update staff_tasks set status='cancelled', closed_at=now() where id=p_id;
    perform _task_ev(p_id,'cancelled',p_text);
  elsif p_action = 'reopen' then
    if not adm then raise exception 'Возвращает в работу только администратор'; end if;
    if t.status not in ('done','cancelled') then raise exception 'Задача и так открыта'; end if;
    if coalesce(trim(p_text),'')='' then raise exception 'Напишите, что нужно сделать заново'; end if;
    update staff_tasks set status='open', closed_at=null, submitted_at=null, notified_at=null, result=null, admin_note=trim(p_text) where id=p_id;
    perform _task_ev(p_id,'reopened',p_text);
  else
    raise exception 'Неизвестное действие';
  end if;
end $$;

create or replace function public.task_delete(p_id bigint) returns void language plpgsql security definer set search_path=public as $$
begin
  if not is_admin() then raise exception 'Только администратор'; end if;
  delete from staff_tasks where id=p_id;
end $$;

-- Цифры для значка на вкладке: у сотрудника просрочено и новых (не взятых в работу); у администратора на проверке и просрочено
create or replace function public.tasks_counts() returns jsonb language sql stable security definer set search_path=public as $$
  select jsonb_build_object(
    'overdue', count(*) filter (where t.status in ('open','in_progress') and t.due_at < now()),
    'fresh',   count(*) filter (where t.status = 'open' and t.assignee = auth.uid()),
    'review',  count(*) filter (where t.status = 'review' and is_admin()))
  from staff_tasks t
  where is_staff() and (is_admin() or t.assignee=auth.uid())
$$;

revoke all on function public._task_ev(bigint,text,text), public.tasks_list(), public.task_save(bigint,text,text,uuid,integer[],text,timestamptz),
  public.task_action(bigint,text,text), public.task_delete(bigint), public.tasks_counts() from public, anon;
grant execute on function public.tasks_list(), public.task_save(bigint,text,text,uuid,integer[],text,timestamptz),
  public.task_action(bigint,text,text), public.task_delete(bigint), public.tasks_counts() to authenticated;
