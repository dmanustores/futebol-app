import { connection } from "next/server";
import {
  calcularPrazoPresenca,
  dentroPrazoPresenca,
} from "@/src/domain/presenca";
import { getDb } from "@/src/server/db";
import {
  exigirPermissaoAlgumaAcao,
  jsonErro,
  jsonOk,
} from "@/src/server/guards";
import { temPermissaoGestao } from "@/src/domain/permissoes";

/**
 * GET /api/grupos/[grupoId]/presenca
 * Retorna o jogo mais recente para marcação de presença (titulares ativos)
 * e as advertências ativas do grupo.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  await connection();
  const { grupoId } = await context.params;

  const auth = await exigirPermissaoAlgumaAcao(grupoId, [
    "tela.presenca",
    "mem.advertencias",
  ]);
  if (!auth.ok) return auth.resposta;

  const podeVerPresenca = temPermissaoGestao(auth.dados.ctxPerm, "tela.presenca");
  const podeGerenciarAdm = temPermissaoGestao(
    auth.dados.ctxPerm,
    "mem.advertencias",
  );

  const db = getDb();
  const [grupoRes, jogosRes, advRes, membrosAtivosRes] = await Promise.all([
    db.from("grupos").select("id, nome, fuso").eq("id", grupoId).maybeSingle(),
    db
      .from("jogos")
      .select("id, data_hora, status")
      .eq("grupo_id", grupoId)
      .order("data_hora", { ascending: false })
      .limit(5),
    db
      .from("advertencias")
      .select(
        "id, membro_id, jogo_id, motivo, criado_em, membros!inner(grupo_id, apelido)",
      )
      .eq("ativa", true)
      .eq("membros.grupo_id", grupoId)
      .order("criado_em", { ascending: false }),
    db
      .from("membros")
      .select("id, apelido")
      .eq("grupo_id", grupoId)
      .eq("status", "ativo")
      .order("apelido", { ascending: true }),
  ]);

  const grupo = grupoRes.data;
  if (!grupo) return jsonErro("grupo_nao_encontrado", 404);
  const fuso = grupo.fuso || "America/Sao_Paulo";
  const agora = new Date();
  const jogos = jogosRes.data;

  // Prioriza o jogo mais recente que ainda está dentro do prazo de presença
  const jogoEscolhido =
    (jogos ?? []).find((j) =>
      dentroPrazoPresenca(new Date(j.data_hora), agora, fuso),
    ) ??
    jogos?.[0] ??
    null;

  let titulares: Array<{
    id: string;
    membro_id: string;
    ordem: number;
    apelido: string;
    posicao: string;
    forma_pagamento: string;
    status_pagamento: string;
    presenca: "presente" | "falta" | null;
  }> = [];

  if (jogoEscolhido && podeVerPresenca) {
    const { data: rows } = await db
      .from("inscricoes")
      .select(
        "id, membro_id, eh_convidado, convidado_nome, ordem, posicao, forma_pagamento, status_pagamento, presenca, membro:membros!inscricoes_membro_id_fkey(apelido)",
      )
      .eq("jogo_id", jogoEscolhido.id)
      .eq("situacao", "ativa")
      .eq("tipo", "titular")
      .order("ordem", { ascending: true });

    titulares = (rows ?? []).map((r) => {
      const m = Array.isArray(r.membro) ? r.membro[0] : r.membro;
      return {
        id: r.id,
        membro_id: r.membro_id ?? "",
        ordem: r.ordem,
        apelido: r.eh_convidado
          ? `${r.convidado_nome ?? "Convidado"} (convidado)`
          : (m?.apelido ?? "Jogador"),
        posicao: r.posicao,
        forma_pagamento: r.forma_pagamento,
        status_pagamento: r.status_pagamento,
        presenca: (r.presenca as "presente" | "falta" | null) ?? null,
      };
    });
  }

  const advertenciasAtivas = (advRes.data ?? []).map((a) => {
    const m = Array.isArray(a.membros) ? a.membros[0] : a.membros;
    return {
      id: a.id,
      membro_id: a.membro_id,
      apelido: m.apelido,
      motivo: a.motivo,
      criado_em: a.criado_em,
    };
  });

  const membrosAtivos = podeGerenciarAdm ? membrosAtivosRes.data : [];

  return jsonOk({
    grupo: { id: grupo.id, nome: grupo.nome, fuso },
    jogo: jogoEscolhido
      ? {
          ...jogoEscolhido,
          prazo_presenca: calcularPrazoPresenca(
            new Date(jogoEscolhido.data_hora),
            fuso,
          ).toISOString(),
          dentro_prazo: dentroPrazoPresenca(
            new Date(jogoEscolhido.data_hora),
            agora,
            fuso,
          ),
        }
      : null,
    titulares,
    advertenciasAtivas,
    membrosAtivos: membrosAtivos ?? [],
    permissoes: {
      podeVerPresenca,
      podeGerenciarAdm,
    },
  });
}
