-- Согласование изменений сотрудников администратором (миграция change_review, 2026-12-20).
-- У группы флаг perms.review = 'required'. Изменения сотрудника такой группы сохраняются сразу, но попадают в журнал
-- change_log со статусом pending («на проверке»): что изменено, было → стало, кто, когда, к какому клиенту относится.
-- Администратор подтверждает (запись остаётся как есть) или отклоняет (в данных возвращается прежнее значение).
-- Журнал пишут триггеры на таблицах с данными, поэтому согласование работает на всех вкладках без переделки каждой.

create table if not exists public.change_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),          -- первая правка
  updated_at timestamptz not null default now(),  -- последняя правка (правки одного человека в одной строке склеиваются)
  user_id uuid references auth.users(id) on delete set null,
  user_name text,
  tbl text not null,
  pk jsonb not null,                              -- ключ строки, например {"id": 12}
  op text not null check (op in ('I','U','D')),   -- добавлено, изменено, удалено
  case_no integer,                                -- клиент (дело), к которому относится строка
  old jsonb,                                      -- I: нет; U: прежние значения изменённых полей; D: вся строка
  new jsonb,                                      -- I: вся строка; U: новые значения; D: нет
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  note text
);
create index if not exists change_log_status_idx on public.change_log(status, updated_at desc);
create index if not exists change_log_row_idx on public.change_log(tbl, user_id) where status='pending';
alter table public.change_log enable row level security;   -- политик нет: чтение и решения только через функции
revoke all on public.change_log from anon, authenticated;

-- Нужно ли согласование изменений текущего сотрудника
create or replace function public.needs_review() returns boolean language sql stable security definer set search_path=public as $$
  select coalesce((select not r.is_admin and coalesce(r.perms->>'review','')='required'
                   from staff s join roles r on r.id=s.role_id where s.user_id=auth.uid() and s.active), false);
$$;

-- Клиент (дело) по строке
create or replace function public.log_case_of(p_tbl text, r jsonb) returns integer language sql stable security definer set search_path=public as $$
  select case
    when p_tbl in ('clients','client_history','commissions','mediator_commissions') then nullif(r->>'case_no','')::integer
    when p_tbl in ('applications','client_amounts','client_billing','client_payments')
      then (select c.case_no from clients c where c.id = nullif(r->>'client_id','')::bigint)
    when p_tbl in ('application_requests','application_mediator')
      then (select c.case_no from applications a join clients c on c.id=a.client_id where a.id = nullif(r->>'application_id','')::bigint)
    when p_tbl = 'client_insurances'
      then (select m.case_no from commissions m where m.id = nullif(r->>'commission_id','')::bigint)
    else null end;
$$;

-- Триггер журнала. Аргументы триггера: столбцы первичного ключа.
create or replace function public.log_change() returns trigger language plpgsql security definer set search_path=public as $$
declare
  uid uuid := auth.uid(); rn jsonb; ro jsonb; rowpk jsonb := '{}'::jsonb; k text;
  dold jsonb := '{}'::jsonb; dnew jsonb := '{}'::jsonb; l change_log; uname text;
begin
  -- служебные вызовы без пользователя, администратор и группы без согласования не логируются;
  -- производные изменения (синхронизация флагов, каскадные удаления) логируются отдельными строками, чтобы отклонение вернуло всё
  if uid is null or not needs_review() then return null; end if;
  if tg_op <> 'INSERT' then ro := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then rn := to_jsonb(new); end if;
  foreach k in array tg_argv loop rowpk := rowpk || jsonb_build_object(k, coalesce(ro, rn)->k); end loop;
  select coalesce(s.name, s.email) into uname from staff s where s.user_id = uid;
  select * into l from change_log where status='pending' and user_id=uid and tbl=tg_table_name and change_log.pk = rowpk order by id desc limit 1;

  if tg_op = 'INSERT' then
    insert into change_log(user_id,user_name,tbl,pk,op,case_no,new) values (uid,uname,tg_table_name,rowpk,'I',log_case_of(tg_table_name,rn),rn);
  elsif tg_op = 'UPDATE' then
    for k in select jsonb_object_keys(rn) loop
      if k in ('updated_at','created_at') then continue; end if;
      if rn->k is distinct from ro->k then dold := dold || jsonb_build_object(k, ro->k); dnew := dnew || jsonb_build_object(k, rn->k); end if;
    end loop;
    if dnew = '{}'::jsonb then return null; end if;
    if l.id is null then
      insert into change_log(user_id,user_name,tbl,pk,op,case_no,old,new) values (uid,uname,tg_table_name,rowpk,'U',log_case_of(tg_table_name,rn),dold,dnew);
    elsif l.op = 'I' then
      update change_log set new = l.new || dnew, updated_at = now() where id = l.id;
    else -- U: прежнее значение берём самое первое, новое самое последнее
      for k in select jsonb_object_keys(dnew) loop
        if not (l.old ? k) then l.old := l.old || jsonb_build_object(k, dold->k); end if;
        l.new := l.new || jsonb_build_object(k, dnew->k);
      end loop;
      -- если все поля вернулись к исходным значениям, запись не нужна
      if not exists (select 1 from jsonb_each(l.new) e where e.value is distinct from l.old->e.key) then
        delete from change_log where id = l.id;
      else
        update change_log set old = l.old, new = l.new, updated_at = now() where id = l.id;
      end if;
    end if;
  else -- DELETE
    if l.id is null then
      insert into change_log(user_id,user_name,tbl,pk,op,case_no,old) values (uid,uname,tg_table_name,rowpk,'D',log_case_of(tg_table_name,ro),ro);
    elsif l.op = 'I' then
      delete from change_log where id = l.id;                       -- добавил и сам удалил: следа нет
    else
      update change_log set op='D', old = ro || l.old, new = null, updated_at = now() where id = l.id;
    end if;
  end if;
  return null;
end $$;

-- Триггеры на таблицах с данными (первичный ключ берётся из каталога)
do $$
declare t text; pkc text;
begin
  foreach t in array array['clients','client_history','client_amounts','client_billing','client_payments','client_insurances',
                           'applications','application_requests','application_mediator','commissions','mediator_commissions',
                           'mediators','commission_companies','commission_rates','price_items','services','residence_types'] loop
    select string_agg(quote_literal(a.attname), ',' order by a.attnum) into pkc
      from pg_index i join pg_attribute a on a.attrelid=i.indrelid and a.attnum=any(i.indkey)
      where i.indrelid=('public.'||t)::regclass and i.indisprimary;
    execute format('drop trigger if exists zz_log_change on public.%I', t);
    execute format('create trigger zz_log_change after insert or update or delete on public.%I for each row execute function public.log_change(%s)', t, pkc);
  end loop;
end $$;

-- Условие по ключу строки: alias."id" = '12' and ...
create or replace function public.log_where(p_alias text, p_pk jsonb) returns text language sql immutable as $$
  select string_agg(format('%I.%I = %L', p_alias, e.key, e.value #>> '{}'), ' and ') from jsonb_each(p_pk) e;
$$;

-- Подтвердить
create or replace function public.review_approve(p_ids bigint[]) returns integer language plpgsql security definer set search_path=public as $$
declare n integer;
begin
  if not is_admin() then raise exception 'Только администратор'; end if;
  update change_log set status='approved', reviewed_by=auth.uid(), reviewed_at=now() where id = any(p_ids) and status='pending';
  get diagnostics n = row_count;
  return n;
end $$;

-- Отклонить: вернуть прежние данные. Порядок: добавленное (дети раньше родителей), изменённое, удалённое (родители раньше детей);
-- строки, которые не прошли из-за связей между таблицами, повторяются (до 6 проходов). Вычисляемые столбцы пропускаются.
create or replace function public.review_reject(p_ids bigint[], p_note text default null) returns jsonb language plpgsql security definer set search_path=public as $$
declare l change_log; cols text; sets text; rel regclass; done integer := 0; pass integer; prog boolean; rest bigint[]; errs jsonb := '{}'::jsonb; fails jsonb := '[]'::jsonb; k bigint;
begin
  if not is_admin() then raise exception 'Только администратор'; end if;
  select array_agg(id) into rest from change_log where id = any(p_ids) and status='pending';
  for pass in 1..6 loop
    exit when rest is null or cardinality(rest) = 0;
    prog := false;
    for l in select * from change_log where id = any(rest) order by case op when 'I' then 0 when 'U' then 1 else 2 end,
                                                                  case when op='D' then id else -id end loop
      begin
        rel := ('public.' || quote_ident(l.tbl))::regclass;
        select string_agg(quote_ident(a.attname), ',' order by a.attnum) into cols from pg_attribute a
          where a.attrelid=rel and a.attnum>0 and not a.attisdropped and a.attgenerated='';
        if l.op = 'I' then
          execute format('delete from public.%I where %s', l.tbl, log_where(l.tbl, l.pk));
        elsif l.op = 'U' then
          select string_agg(format('%I = r.%I', a.attname, a.attname), ', ') into sets from pg_attribute a
            where a.attrelid=rel and a.attnum>0 and not a.attisdropped and a.attgenerated='' and l.old ? a.attname;
          if sets is not null then
            execute format('update public.%I t set %s from jsonb_populate_record(null::public.%I, $1) r where %s', l.tbl, sets, l.tbl, log_where('t', l.pk)) using l.old;
          end if;
        else
          execute format('insert into public.%I (%s) overriding system value select %s from jsonb_populate_record(null::public.%I, $1)', l.tbl, cols, cols, l.tbl) using l.old;
        end if;
        update change_log set status='rejected', reviewed_by=auth.uid(), reviewed_at=now(), note=nullif(trim(p_note),'') where id=l.id;
        rest := array_remove(rest, l.id); done := done + 1; prog := true;
      exception when others then
        errs := errs || jsonb_build_object(l.id::text, sqlerrm);
      end;
    end loop;
    exit when not prog;
  end loop;
  if rest is not null and cardinality(rest) > 0 then
    foreach k in array rest loop
      fails := fails || jsonb_build_array(jsonb_build_object('id', k, 'error', errs->>(k::text)));
    end loop;
  end if;
  return jsonb_build_object('done', done, 'failed', fails);
end $$;

-- Отклонённое можно вернуть: заново применить изменения сотрудника и либо подтвердить их (p_to='approved'),
-- либо вернуть «на проверку» (p_to='pending'). Обратное к review_reject; конфликты (строку уже изменили или удалили) возвращаются в failed.
create or replace function public.review_reapply(p_ids bigint[], p_to text) returns jsonb language plpgsql security definer set search_path=public as $$
declare l change_log; cols text; sets text; rel regclass; done integer := 0; pass integer; prog boolean; rest bigint[]; errs jsonb := '{}'::jsonb; fails jsonb := '[]'::jsonb; k bigint;
begin
  if not is_admin() then raise exception 'Только администратор'; end if;
  if p_to not in ('approved','pending') then raise exception 'Неверный статус'; end if;
  select array_agg(id) into rest from change_log where id = any(p_ids) and status='rejected';
  for pass in 1..6 loop
    exit when rest is null or cardinality(rest) = 0;
    prog := false;
    for l in select * from change_log where id = any(rest) order by case op when 'I' then 0 when 'U' then 1 else 2 end,
                                                                  case when op='I' then id else -id end loop
      begin
        rel := ('public.' || quote_ident(l.tbl))::regclass;
        select string_agg(quote_ident(a.attname), ',' order by a.attnum) into cols from pg_attribute a
          where a.attrelid=rel and a.attnum>0 and not a.attisdropped and a.attgenerated='';
        if l.op = 'I' then
          execute format('insert into public.%I (%s) overriding system value select %s from jsonb_populate_record(null::public.%I, $1)', l.tbl, cols, cols, l.tbl) using l.new;
        elsif l.op = 'U' then
          select string_agg(format('%I = r.%I', a.attname, a.attname), ', ') into sets from pg_attribute a
            where a.attrelid=rel and a.attnum>0 and not a.attisdropped and a.attgenerated='' and l.new ? a.attname;
          if sets is not null then
            execute format('update public.%I t set %s from jsonb_populate_record(null::public.%I, $1) r where %s', l.tbl, sets, l.tbl, log_where('t', l.pk)) using l.new;
          end if;
        else
          execute format('delete from public.%I where %s', l.tbl, log_where(l.tbl, l.pk));
        end if;
        if p_to = 'approved' then
          update change_log set status='approved', reviewed_by=auth.uid(), reviewed_at=now(), note=null where id=l.id;
        else
          update change_log set status='pending', reviewed_by=null, reviewed_at=null, note=null, updated_at=now() where id=l.id;
        end if;
        rest := array_remove(rest, l.id); done := done + 1; prog := true;
      exception when others then
        errs := errs || jsonb_build_object(l.id::text, sqlerrm);
      end;
    end loop;
    exit when not prog;
  end loop;
  if rest is not null and cardinality(rest) > 0 then
    foreach k in array rest loop
      fails := fails || jsonb_build_array(jsonb_build_object('id', k, 'error', errs->>(k::text)));
    end loop;
  end if;
  return jsonb_build_object('done', done, 'failed', fails);
end $$;
revoke all on function public.review_reapply(bigint[],text) from public, anon;
grant execute on function public.review_reapply(bigint[],text) to authenticated;

-- Список для администратора (за последние p_days дней; «на проверке» без ограничения по дням)
create or replace function public.review_list(p_status text default 'pending', p_days integer default 30)
returns table(id bigint, at timestamptz, updated_at timestamptz, user_id uuid, user_name text, tbl text, pk jsonb, op text, case_no integer,
              client_name text, old jsonb, new jsonb, status text, reviewed_at timestamptz)
language sql stable security definer set search_path=public as $$
  select g.id, g.at, g.updated_at, g.user_id, coalesce(g.user_name, s.name, s.email), g.tbl, g.pk, g.op, g.case_no,
         (select string_agg(trim(coalesce(c.first_name,'')||' '||coalesce(c.last_name,'')), ', ' order by c.member_no) from clients c where c.case_no=g.case_no),
         g.old, g.new, g.status, g.reviewed_at
  from change_log g left join staff s on s.user_id=g.user_id
  where is_admin() and g.status = p_status and (p_status='pending' or g.updated_at > now() - make_interval(days => p_days))
  order by g.updated_at desc, g.id desc
  limit 3000
$$;

create or replace function public.review_count() returns integer language sql stable security definer set search_path=public as $$
  select case when is_admin() then (select count(*)::integer from change_log where status='pending')
              else (select count(*)::integer from change_log where status='pending' and user_id=auth.uid()) end
$$;

revoke all on function public.needs_review(), public.log_case_of(text,jsonb), public.log_change(), public.log_where(text,jsonb),
  public.review_approve(bigint[]), public.review_reject(bigint[],text), public.review_list(text,integer), public.review_count() from public, anon;
grant execute on function public.needs_review(), public.review_approve(bigint[]), public.review_reject(bigint[],text),
  public.review_list(text,integer), public.review_count() to authenticated;

-- my_access: флаг «изменения требуют согласования» для интерфейса
create or replace function public.my_access() returns jsonb language sql stable security definer set search_path=public as $$
  select jsonb_build_object('admin',r.is_admin,'role',r.name,'name',coalesce(s.name,s.email),'perms',r.perms,
                            'scoped',(not r.is_admin and coalesce(r.perms->>'scope','')='granted'),
                            'review',(not r.is_admin and coalesce(r.perms->>'review','')='required'))
  from staff s join roles r on r.id=s.role_id where s.user_id=auth.uid() and s.active;
$$;

-- Включить согласование для группы «Сотрудник»
update public.roles set perms = jsonb_set(perms, '{review}', '"required"'::jsonb, true) where name='Сотрудник' and not is_admin;

-- Запросы сотрудников администратору убраны, их заменило согласование (миграция drop_change_requests, 2026-12-20)
drop function if exists public.request_resolve(bigint, text, text);
drop function if exists public.requests_list();
drop table if exists public.change_requests;
