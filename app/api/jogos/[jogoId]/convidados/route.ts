import { after } from "next/server";
import { z } from "zod";
import { calcularLimitesListaGrupo, extrairConfigGrupo } from "@/src/schemas/grupos";
import { getDb } from "@/src/server/db";
import {
  exigirSessao,
  jsonErro,
  jsonOk,
  obterMembroDoGrupo,
  verificarPermissaoMembro,
} from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import { executarTickGrupo } from "@/src/server/tick";

const criarConvidadoSchema = z.object({
  nome: z
    .string()
    .trim()
    .min(2, "Informe o nome do convidado (mínimo 2 caracteres).")
    .max(60, "Nome do convidado muito longo (máximo 60 caracteres)."),
  posicao: z.enum(["linha", "goleiro"]).default("linha"),
});

/**
 * POST /api/jogos/[jogoId]/convidados
 * Adiciona um convidado diretamente na fila de suplentes (atrás dos membros do grupo).
 * Pagamento obrigatório via Pix caso suba para titular.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ jogoId: string }> },
) {
  const { jogoId } = await context.params;
  const db = getDb();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("JSON inválido.", 400, "json_invalido");
  }

  const parsed = criarConvidadoSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "Dados inválidos.",
      400,
      "validacao",
    );
  }

  const [jogoRes, sessaoRes] = await Promise.all([
    db
      .from("jogos")
      .select("id, grupo_id, data_hora, status")
      .eq("id", jogoId)
      .maybeSingle(),
    exigirSessao(),
  ]);

  if (!sessaoRes.ok) return sessaoRes.resposta;
  const { data: jogo, error: erroJogo } = jogoRes;
  if (erroJogo) return jsonErro("falha_banco", 500);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  const [membroEncontrado, tick] = await Promise.all([
    obterMembroDoGrupo(jogo.grupo_id, sessaoRes.dados.id),
    executarTickGrupo(jogo.grupo_id),
  ]);

  const auth = verificarPermissaoMembro(
    sessaoRes.dados,
    membroEncontrado,
    "membro",
  );
  if (!auth.ok) return auth.resposta;

  const membro = auth.dados.membro;
  if (!membro || membro.status !== "ativo") {
    return jsonErro(
      "Apenas membros ativos do grupo podem adicionar convidados.",
      403,
      "membro_nao_ativo",
    );
  }

  const config = extrairConfigGrupo(tick.grupo?.config);

  if (!config.convidados_ativo) {
    return jsonErro(
      "Convidados estão desativados para este grupo no momento.",
      403,
      "convidados_desativados",
    );
  }

  const limiteTotalConvidados = config.convidados_limite_total ?? 5;
  if (limiteTotalConvidados !== null) {
    const { count: qtdConvidadosAtivos, error: erroContagem } = await db
      .from("inscricoes")
      .select("id", { count: "exact", head: true })
      .eq("jogo_id", jogoId)
      .eq("eh_convidado", true)
      .eq("situacao", "ativa");

    if (erroContagem) {
      return jsonErro("falha_banco", 500);
    }

    if ((qtdConvidadosAtivos ?? 0) >= limiteTotalConvidados) {
      return jsonErro(
        limiteTotalConvidados === 1
          ? "Esta partida já atingiu o limite de 1 convidado."
          : `Esta partida já atingiu o limite de ${limiteTotalConvidados} convidados.`,
        409,
        "limite_total_convidados_atingido",
      );
    }
  }

  const { data: rpcData, error: erroRpc } = await db.rpc(
    "inscrever_convidado",
    {
      p_jogo_id: jogoId,
      p_convidado_por_membro_id: membro.id,
      p_convidado_nome: parsed.data.nome,
      p_posicao: parsed.data.posicao,
      p_limite_por_membro: config.convidados_limite_por_membro ?? null,
    },
  );

  if (erroRpc || !rpcData) {
    return jsonErro(
      "Não foi possível adicionar o convidado.",
      500,
      "falha_rpc",
    );
  }

  const resultado = rpcData as {
    ok: boolean;
    erro?: string;
    codigo?: string;
    inscricao_id?: string;
    tipo?: "suplente";
    ordem?: number;
    posicao?: "linha" | "goleiro";
    convidado_nome?: string;
    forma_pagamento?: "pix" | "dinheiro" | "cartao";
    status_pagamento?: string;
    lista_fechou?: boolean;
  };

  if (!resultado.ok) {
    const limites = calcularLimitesListaGrupo(config);
    const mensagens: Record<string, string> = {
      nome_convidado_invalido: "Informe um nome válido para o convidado.",
      posicao_invalida: "Posição inválida.",
      lista_nao_aberta: "A lista não está aberta para novos convidados.",
      lista_lotada: `A lista já atingiu o limite de ${limites.vagasTotais} inscritos.`,
      suplentes_lotados: `A fila de suplentes (${limites.vagasSuplentes} vagas) já está completa.`,
      limite_convidados_atingido:
        config.convidados_limite_por_membro === 1
          ? "Você já atingiu o limite de 1 convidado neste jogo."
          : `Você já atingiu o limite de ${config.convidados_limite_por_membro} convidados neste jogo.`,
    };
    const statusHttp = Number(resultado.codigo) || 409;
    return jsonErro(
      mensagens[resultado.erro ?? ""] ?? "Não foi possível adicionar o convidado.",
      statusHttp,
      resultado.erro,
    );
  }

  const formaPagamentoFinal = resultado.forma_pagamento ?? "pix";
  const statusPagamentoFinal =
    resultado.status_pagamento ??
    (formaPagamentoFinal === "pix" ? "pendente" : "local");

  after(async () => {
    await registrarLog({
      grupoId: jogo.grupo_id,
      usuarioId: auth.dados.usuario.id,
      acao: "convidado_inscrito",
      entidade: "inscricoes",
      entidadeId: resultado.inscricao_id,
      depois: {
        tipo: "suplente",
        ordem: resultado.ordem,
        posicao: resultado.posicao,
        convidado_nome: resultado.convidado_nome,
        convidado_por_membro_id: membro.id,
        forma_pagamento: formaPagamentoFinal,
        status_pagamento: statusPagamentoFinal,
      },
    });
  });

  return jsonOk(
    {
      ok: true,
      inscricao: {
        id: resultado.inscricao_id,
        tipo: "suplente",
        ordem: resultado.ordem,
        posicao: resultado.posicao,
        convidado_nome: resultado.convidado_nome,
        forma_pagamento: formaPagamentoFinal,
        status_pagamento: statusPagamentoFinal,
      },
      lista_fechou: Boolean(resultado.lista_fechou),
    },
    201,
  );
}
