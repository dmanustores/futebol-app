-- Permite mover cadastros pendentes para a fila "Para aprovar depois"
-- sem travar o modal/badge de aprovações urgentes.
alter table membros
  add column if not exists adiado_em timestamptz;

create index if not exists idx_membros_grupo_pendentes_ativos
  on membros (grupo_id, criado_em)
  where status = 'pendente' and adiado_em is null;
