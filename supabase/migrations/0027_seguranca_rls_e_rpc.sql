-- Etapa 27: Reforço de segurança no banco (RLS em pagamentos_pix_lotes,
-- restrição de execução das funções SECURITY DEFINER para service_role
-- e expiração de senha temporária).

-- 1. Habilitar RLS em pagamentos_pix_lotes (sem políticas públicas: acesso exclusivo via service_role)
alter table if exists public.pagamentos_pix_lotes enable row level security;

-- 2. Revogar execução pública (anon / authenticated) nas RPCs SECURITY DEFINER
revoke execute on function public.inscrever(uuid, uuid, text, timestamptz) from public, anon, authenticated;
grant execute on function public.inscrever(uuid, uuid, text, timestamptz) to service_role;

revoke execute on function public.inscrever(uuid, uuid, text, timestamptz, boolean) from public, anon, authenticated;
grant execute on function public.inscrever(uuid, uuid, text, timestamptz, boolean) to service_role;

revoke execute on function public.inscrever_convidado(uuid, uuid, text, text, integer) from public, anon, authenticated;
grant execute on function public.inscrever_convidado(uuid, uuid, text, text, integer) to service_role;

revoke execute on function public.registrar_erro_sistema(
  text, text, text, text, text, text, text, text[], text, uuid, uuid, text, text, boolean
) from public, anon, authenticated;
grant execute on function public.registrar_erro_sistema(
  text, text, text, text, text, text, text, text[], text, uuid, uuid, text, text, boolean
) to service_role;

-- 3. Coluna para expiração de senha temporária (24h após geração)
alter table if exists public.usuarios
  add column if not exists senha_temporaria_expira_em timestamptz;
