-- «Нотариальные переводы»: реальная стоимость перевода (Tarifa, без IVA) правится вручную по каждой строке;
-- пусто — считается из озвученной суммы / 1,21
alter table public.client_amounts add column if not exists tarifa numeric;
