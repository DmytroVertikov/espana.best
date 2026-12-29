-- Excel-импорт может добавлять клиентов без фамилии.
-- Имя по-прежнему обязательно; пустая строка last_name хранится вместо NULL.
alter table public.clients
  drop constraint if exists clients_last_name_not_blank;
