-- Etapa 25: Flag para distinguir fechamento manual da lista pelo ADM/Fiscal
-- e impedir reabertura automática enquanto estiver fechada manualmente.

alter table jogos
  add column if not exists fechado_manual boolean not null default false;
