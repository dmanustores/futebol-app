-- Etapa 24: Exibe o card "Time Montagem Manual" na tela Times somente após finalizar a edição manual
alter table public.sorteios
  add column if not exists manual_finalizado boolean not null default false;
