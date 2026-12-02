-- Armazena a sessão/credenciais do bot Baileys no Supabase para sobreviver a reinícios
-- sem necessidade de banco externo nem disco persistente.
create table if not exists public.whatsapp_bot_sessoes (
  instancia text not null,
  chave text not null,
  dados jsonb not null,
  atualizado_em timestamptz not null default now(),
  primary key (instancia, chave)
);

-- RLS habilitada sem políticas públicas: apenas service_role (servidor do bot) acessa.
alter table public.whatsapp_bot_sessoes enable row level security;
