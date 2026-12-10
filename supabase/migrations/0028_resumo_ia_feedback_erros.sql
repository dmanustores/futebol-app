-- Etapa 28: Resumo curto em 1 frase para feedbacks e erros do sistema

alter table feedbacks
  add column if not exists resumo text;

alter table erros_sistema
  add column if not exists resumo text;
