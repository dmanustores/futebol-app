-- Etapa 21: Identificação do pagador no comprovante Pix e alerta automático para conferência do ADM

alter table pagamentos
  add column if not exists pagador_comprovante text,
  add column if not exists alerta_adm text;
