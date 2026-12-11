-- Suporte a vínculo de conta Google mantendo telefone (WhatsApp) como base do usuário
alter table usuarios
  add column if not exists google_id text unique;

create index if not exists idx_usuarios_google_id
  on usuarios (google_id)
  where google_id is not null;

create index if not exists idx_usuarios_email_lower
  on usuarios (lower(email))
  where email is not null;
