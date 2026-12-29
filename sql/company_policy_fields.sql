-- Дополнительные поля реестра страховых полисов.
-- Дата окончания продолжает храниться в client_insurances.until,
-- откуда её читают карточки клиентов и напоминания.
alter table public.commissions
  add column if not exists policy_number text,
  add column if not exists insurance_company text;
