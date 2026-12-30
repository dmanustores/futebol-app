-- Permite ao Superadmin bloquear/travar temporariamente um grupo sem apagar seus dados.
ALTER TABLE public.grupos
  ADD COLUMN IF NOT EXISTS bloqueado boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS bloqueado_motivo text;
