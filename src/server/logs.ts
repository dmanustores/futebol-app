import "server-only";
import { getDb } from "@/src/server/db";

export interface NovoLog {
  grupoId?: string | null;
  usuarioId?: string | null;
  acao: string;
  entidade: string;
  entidadeId?: string | null;
  antes?: Record<string, unknown> | null;
  depois?: Record<string, unknown> | null;
}

/**
 * Logs são somente inserção (PRD seção 2).
 * Erros de log não derrubam a operação principal, mas são registrados no console do servidor.
 */
export async function registrarLog(dados: NovoLog): Promise<void> {
  const { error } = await getDb().from("logs").insert({
    grupo_id: dados.grupoId ?? null,
    usuario_id: dados.usuarioId ?? null,
    acao: dados.acao,
    entidade: dados.entidade,
    entidade_id: dados.entidadeId ?? null,
    antes: dados.antes ?? null,
    depois: dados.depois ?? null,
  });

  if (error) {
    console.error("Falha ao registrar log:", error.code, error.message);
  }
}
