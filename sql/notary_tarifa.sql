-- «Нотариальные переводы»: реальная стоимость (Tarifa, без IVA) правится вручную; пусто — считается из озвученной суммы
alter table public.client_billing add column if not exists notary_tarifa numeric;
