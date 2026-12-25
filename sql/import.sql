-- «Импорт из Excel» (import.js): клиенты получают номера дел из файла, поэтому после импорта
-- счётчик clients_case_no_seq нужно сдвинуть за наибольший номер. Только администратор.
create or replace function public.clients_sync_case_seq() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'только администратор'; end if;
  perform setval('public.clients_case_no_seq',
    greatest((select coalesce(max(case_no),1) from public.clients),
             (select last_value from public.clients_case_no_seq)), true);
end $$;
revoke all on function public.clients_sync_case_seq() from public, anon;
grant execute on function public.clients_sync_case_seq() to authenticated;
