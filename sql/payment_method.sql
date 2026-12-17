-- Способ оплаты в истории оплат («Услуги»)
alter table public.client_payments add column if not exists method text;
