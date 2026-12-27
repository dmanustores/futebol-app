import { after } from "next/server";
import { calcularRodadaAtual } from "@/src/domain/cronograma";
import { ehStatusPagamentoConfirmadoNaPromocao } from "@/src/domain/pagamento";
import { calcularPrazoPagamentoPromocao } from "@/src/domain/inscricao";
import { calcularLimitesListaGrupo, extrairConfigGrupo } from "@/src/schemas/grupos";
import { getDb } from "@/src/server/db";
import {
  exigirSessao,
  jsonErro,
  jsonOk,
  obterMembroDoGrupo,
  obterPermissoesDoGrupo,
  verificarPermissaoAcaoMembro,
} from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import { criarAvisoENotificar } from "@/src/server/notificacoes";

/**
 * POST /api/inscricoes/[inscricaoId]/promover
 * Somente ADM, Fiscal ou Superadmin.
 * Promove manualmente um suplente (membro ou convidado) para a lista de titulares,
 * mesmo antes das 16h e mesmo que a promoção automática antes do prazo esteja desativada.
 */
export async function POST(
  _request: Request,
  context: { params: Promise<{ inscricaoId: string }> },
) {
  const { inscricaoId } = await context.params;
  const db = getDb();

  const [inscRes, sessaoRes] = await Promise.all([
    db
      .from("inscricoes")
      .select(
        "id, jogo_id, membro_id, eh_convidado, convidado_nome, situacao, tipo, ordem, status_pagamento, prazo_pagamento, membros!inscricoes_membro_id_fkey(apelido), jogos!inner(id, grupo_id, data_hora, status, grupos!inner(fuso, config))",
      )
      .eq("id", inscricaoId)
      .maybeSingle(),
    exigirSessao(),
  ]);

  if (!sessaoRes.ok) return sessaoRes.resposta;
  const { data: insc, error } = inscRes;

  if (error) return jsonErro("falha_banco", 500, undefined, error);
  if (!insc || insc.situacao !== "ativa") {
    return jsonErro("inscricao_nao_encontrada", 404);
  }

  const jogo = Array.isArray(insc.jogos) ? insc.jogos[0] : insc.jogos;
  const grupoRel = jogo?.grupos
    ? Array.isArray(jogo.grupos)
      ? jogo.grupos[0]
      : jogo.grupos
    : null;

  if (!["aberto", "fechado"].includes(jogo.status)) {
    return jsonErro(
      "A lista precisa estar aberta ou fechada para promover suplentes.",
      409,
      "jogo_indisponivel",
    );
  }

  if (insc.tipo !== "suplente") {
    return jsonErro(
      "Este jogador já está na lista de titulares.",
      409,
      "ja_titular",
    );
  }

  const [membroEncontrado, permissoesGrupo, titularesRes] = await Promise.all([
    obterMembroDoGrupo(jogo.grupo_id, sessaoRes.dados.id),
    obterPermissoesDoGrupo(jogo.grupo_id),
    db
      .from("inscricoes")
      .select("id, ordem")
      .eq("jogo_id", jogo.id)
      .eq("situacao", "ativa")
      .eq("tipo", "titular"),
  ]);

  const auth = verificarPermissaoAcaoMembro(
    sessaoRes.dados,
    membroEncontrado,
    permissoesGrupo,
    "lista.controle",
  );
  if (!auth.ok) return auth.resposta;

  const { data: titularesAtivos, error: erroTit } = titularesRes;
  if (erroTit) return jsonErro("falha_banco", 500, undefined, erroTit);

  const configGrupo = extrairConfigGrupo(grupoRel?.config);
  const limites = calcularLimitesListaGrupo(configGrupo);
  const qtdTitulares = (titularesAtivos ?? []).length;

  if (qtdTitulares >= limites.vagasTitulares) {
    return jsonErro(
      "A lista de titulares já está completa.",
      409,
      "titulares_lotados",
    );
  }

  const maiorOrdemTitular = (titularesAtivos ?? []).reduce(
    (max, item) => Math.max(max, item.ordem),
    0,
  );
  const novaOrdemTitular = maiorOrdemTitular + 1;

  const agora = new Date();
  const fuso = grupoRel?.fuso || "America/Sao_Paulo";
  const rodada = calcularRodadaAtual(
    new Date(jogo.data_hora),
    grupoRel?.config,
    fuso,
  );

  const jaConfirmado = ehStatusPagamentoConfirmadoNaPromocao(
    insc.status_pagamento,
  );
  const novoPrazo = jaConfirmado
    ? null
    : calcularPrazoPagamentoPromocao(
        agora,
        rodada.dataHoraPrazoPagamento,
        rodada.janelaSuplenteMinutos,
      ).toISOString();

  const promovidoEmIso = agora.toISOString();

  const { data: atualizada, error: erroUpdate } = await db
    .from("inscricoes")
    .update({
      tipo: "titular",
      ordem: novaOrdemTitular,
      promovido_em: promovidoEmIso,
      prazo_pagamento: novoPrazo,
    })
    .eq("id", inscricaoId)
    .eq("situacao", "ativa")
    .eq("tipo", "suplente")
    .select("id, tipo, ordem, promovido_em, prazo_pagamento")
    .maybeSingle();

  if (erroUpdate) return jsonErro("falha_banco", 500);
  if (!atualizada) {
    return jsonErro("Este jogador já foi promovido ou removido.", 409);
  }

  after(async () => {
    try {
      await registrarLog({
        grupoId: jogo.grupo_id,
        usuarioId: auth.dados.usuario.id,
        acao: "suplente_promovido_manual",
        entidade: "inscricoes",
        entidadeId: inscricaoId,
        antes: { tipo: "suplente", ordem: insc.ordem },
        depois: {
          tipo: "titular",
          ordem: novaOrdemTitular,
          prazo_pagamento: novoPrazo,
        },
      });

      const membroRel = Array.isArray(insc.membros)
        ? insc.membros[0]
        : insc.membros;
      const apelidoPromo = insc.eh_convidado
        ? `${insc.convidado_nome || "Convidado"} (convidado)`
        : membroRel?.apelido || "Um suplente";

      const statusPagamentoTexto = jaConfirmado
        ? "Presença já confirmada."
        : "Acesse o app para confirmar o pagamento dentro do prazo.";

      await criarAvisoENotificar({
        grupoId: jogo.grupo_id,
        tipo: "suplente_promovido",
        tituloPush: "Vaga liberada na lista!",
        texto: `🔄 ${apelidoPromo} foi promovido(a) da suplência para a lista titular da partida! ${statusPagamentoTexto}`,
        urlPush: `/minha-inscricao?grupoId=${jogo.grupo_id}`,
        variaveisTemplate: {
          jogador: apelidoPromo,
          status_pagamento: statusPagamentoTexto,
          pagamento_confirmado: jaConfirmado ? "1" : "0",
          pagamento_local: insc.status_pagamento === "local" ? "1" : "0",
        },
      });
    } catch {
      // Não bloqueia resposta em caso de falha de log/push
    }
  });

  return jsonOk({
    ok: true,
    inscricao: atualizada,
  });
}
