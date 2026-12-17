-- «Услуги»: одну услугу можно добавить клиенту несколько раз; услуга может быть не из прайса (своё название)
alter table public.client_amounts drop constraint client_amounts_pkey;
alter table public.client_amounts add column id bigint generated always as identity primary key;
alter table public.client_amounts alter column item_id drop not null;
alter table public.client_amounts add column name text;
alter table public.client_amounts add constraint client_amounts_what check (item_id is not null or coalesce(btrim(name),'') <> '');
create index client_amounts_client on public.client_amounts (client_id);
drop policy if exists client_amounts_sel on public.client_amounts;
drop policy if exists client_amounts_ins on public.client_amounts;
drop policy if exists client_amounts_upd on public.client_amounts;
drop policy if exists client_amounts_del on public.client_amounts;
create policy client_amounts_sel on public.client_amounts for select to authenticated
  using (case when item_id is null then (can('services','view')) else exists(select 1 from price_items p where p.id=item_id and (can(p.section,'view'))) end);
create policy client_amounts_ins on public.client_amounts for insert to authenticated
  with check (case when item_id is null then (can('services','add') or can('services','edit')) else exists(select 1 from price_items p where p.id=item_id and (can(p.section,'add') or can(p.section,'edit'))) end);
create policy client_amounts_upd on public.client_amounts for update to authenticated
  using (case when item_id is null then (can('services','edit')) else exists(select 1 from price_items p where p.id=item_id and (can(p.section,'edit'))) end)
  with check (case when item_id is null then (can('services','edit')) else exists(select 1 from price_items p where p.id=item_id and (can(p.section,'edit'))) end);
create policy client_amounts_del on public.client_amounts for delete to authenticated
  using (case when item_id is null then (can('services','del') or can('services','edit')) else exists(select 1 from price_items p where p.id=item_id and (can(p.section,'del') or can(p.section,'edit'))) end);
