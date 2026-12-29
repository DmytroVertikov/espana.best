-- Разрешить третий результат решения в подаче и Excel-импорте.
alter table public.applications
  drop constraint if exists applications_decision_check;

alter table public.applications
  add constraint applications_decision_check
  check (decision = any (array['positivo', 'negativo', 'cambiado']::text[]));
