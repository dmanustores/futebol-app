-- Suporte a agendamento de comunicados de novidades (criação e reativação com data/hora)

alter table comunicados_sistema
  add column if not exists agendado_para timestamptz,
  add column if not exists push_pendente boolean not null default false,
  add column if not exists push_titulo text,
  add column if not exists push_mensagem text,
  add column if not exists renotificar_ao_ativar boolean not null default false,
  add column if not exists push_enviado_em timestamptz;

create index if not exists idx_comunicados_sistema_agendado
  on comunicados_sistema (agendado_para)
  where agendado_para is not null and ativo = false;
