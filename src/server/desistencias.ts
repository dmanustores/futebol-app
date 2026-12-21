import "server-only";
import { getDb } from "@/src/server/db";

const ACOES_SAIDA = [
  "inscricao_cancelada",
  "inscricao_removida_adm",
  "convidado_cancelado",
] as const;

export async function obterHorariosSaidaInscricoes(
  inscricaoIds: string[],
): Promise<Map<string, string>> {
  const mapa = new Map<string, string>();
  if (inscricaoIds.length === 0) return mapa;

  const { data } = await getDb()
    .from("logs")
    .select("entidade_id, criado_em")
    .eq("entidade", "inscricoes")
    .in("acao", [...ACOES_SAIDA])
    .in("entidade_id", inscricaoIds)
    .order("criado_em", { ascending: false });

  for (const row of data ?? []) {
    const id = row.entidade_id as string | null;
    const criadoEm = row.criado_em as string | null;
    if (id && criadoEm && !mapa.has(id)) {
      mapa.set(id, criadoEm);
    }
  }

  return mapa;
}
