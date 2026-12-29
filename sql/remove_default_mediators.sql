-- Удалить демонстрационные записи «Посредник 1» ... «Посредник 5»,
-- только если по ним нет истории комиссий.
begin;

delete from public.mediators m
where lower(regexp_replace(trim(m.name), '\s+', ' ', 'g')) in (
  'посредник 1', 'посредник 2', 'посредник 3', 'посредник 4', 'посредник 5'
)
and not exists (
  select 1
  from public.mediator_commissions mc
  where mc.mediator_id = m.id
);

-- Если здесь остались строки, у этих посредников есть история комиссий.
select m.name, count(mc.id) as commission_rows
from public.mediators m
left join public.mediator_commissions mc on mc.mediator_id = m.id
where lower(regexp_replace(trim(m.name), '\s+', ' ', 'g')) in (
  'посредник 1', 'посредник 2', 'посредник 3', 'посредник 4', 'посредник 5'
)
group by m.id, m.name
order by m.name;

commit;
