-- Etapa 34: Versionamento do aceite do Termo de Consentimento e Privacidade (LGPD)
alter table if exists public.usuarios
  add column if not exists termo_versao text;
