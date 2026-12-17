-- Документы для подачи (миграция service_documents)
-- список документов вида услуги: [{"id":"d…","name":"…","extra":false}]
alter table public.services add column if not exists docs jsonb not null default '[]'::jsonb;
-- какие документы предоставлены по подаче: ["id", …]
alter table public.applications add column if not exists docs_provided jsonb not null default '[]'::jsonb;
