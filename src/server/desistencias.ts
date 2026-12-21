import "server-only";
import type { StatusFinanceiroDesistenteFonte } from "@/src/domain/desistencias";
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

/**
 * Consulta pagamentos (estornado/ativo) e créditos gerados (`creditos_membros`)
 * para as inscrições que saíram da lista.
 */
export async function obterStatusFinanceiroDesistentes(
  inscricaoIds: string[],
): Promise<Map<string, StatusFinanceiroDesistenteFonte>> {
  const mapa = new Map<string, StatusFinanceiroDesistenteFonte>();
  if (inscricaoIds.length === 0) return mapa;

  const db = getDb();
  const [pagRes, credRes] = await Promise.all([
    db
      .from("pagamentos")
      .select("inscricao_id, estornado, contestado")
      .in("inscricao_id", inscricaoIds),
    db
      .from("creditos_membros")
      .select("origem_inscricao_id, status")
      .in("origem_inscricao_id", inscricaoIds)
      .neq("status", "estornado"),
  ]);

  for (const p of pagRes.data ?? []) {
    const id = p.inscricao_id as string;
    const atual = mapa.get(id) ?? {
      pixEstornado: false,
      pixAtivo: false,
      creditoGerado: false,
      creditoStatus: null,
    };
    if (p.estornado) {
      atual.pixEstornado = true;
    } else if (!p.contestado) {
      atual.pixAtivo = true;
    }
    mapa.set(id, atual);
  }

  for (const c of credRes.data ?? []) {
    const id = c.origem_inscricao_id as string | null;
    if (!id) continue;
    const status =
      c.status === "disponivel" || c.status === "utilizado" ? c.status : null;
    if (!status) continue;
    const atual = mapa.get(id) ?? {
      pixEstornado: false,
      pixAtivo: false,
      creditoGerado: false,
      creditoStatus: null,
    };
    atual.creditoGerado = true;
    if (atual.creditoStatus !== "disponivel") {
      atual.creditoStatus = status;
    }
    mapa.set(id, atual);
  }

  for (const [, info] of mapa) {
    if (info.pixAtivo) {
      info.pixEstornado = false;
    }
  }

  return mapa;
}
