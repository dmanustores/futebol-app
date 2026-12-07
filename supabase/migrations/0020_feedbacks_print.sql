-- Etapa 20: Suporte a print opcional nos feedbacks dos jogadores

alter table feedbacks
  add column if not exists print_path text;
