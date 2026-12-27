import { after } from "next/server";
import { calcularRodadaAtual } from "@/src/domain/cronograma";
import { ehStatusPagamentoConfirmadoNaPromocao } from "@/src/domain/pagamento";
import {
  calcularPrazoPagamentoPromocao,
  ordenarFilaSuplentes,
  type InscricaoDominio,
} from "@/src/domain/inscricao";
import {
  calcularLimitesListaGrupo,
  extrairConfigGrupo,
} from "@/src/schemas/grupos";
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

interface InscricaoSuplenteRow {
  id: string;
  membro_id: string | null;
  eh_convidado: boolean;
  convidado_nome: string | null;
  tipo: "titular" | "suplente";
  ordem: number;
  status_pagamento: InscricaoDominio["status_pagamento"];
  prazo_pagamento: string | null;
  com_advertencia: boolean;
  membros:
    | { apelido: string | null }
    | Array<{ apelido: string | null }>
    | null;
}

/**
 * POST /api/jogos/[jogoId]/suplentes/promover-todos
 * Respeita a permissão granular `lista.promover` (Superadmin, ADM, Fiscal ou conforme config do grupo).
 * Promove em lote os suplentes da fila na ordem de prioridade oficial até preencher as vagas titulares disponíveis.
 */
export async function POST(
  _request: Request,
  context: { params: Promise<{ jogoId: string }> },
) {
  const { jogoId } = await context.params;
  const db = getDb();

  const [jogoRes, sessaoRes] = await Promise.all([
    db
      .from("jogos")
      .select("id, grupo_id, data_hora, status, grupos!inner(fuso, config)")
      .eq("id", jogoId)
      .maybeSingle(),
    exigirSessao(),
  ]);

  if (!sessaoRes.ok) return sessaoRes.resposta;
  const { data: jogo, error: erroJogo } = jogoRes;

  if (erroJogo) return jsonErro("falha_banco", 500, undefined, erroJogo);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  if (!["aberto", "fechado"].includes(jogo.status)) {
    return jsonErro(
      "A lista precisa estar aberta ou fechada para promover suplentes.",
      409,
      "jogo_indisponivel",
    );
  }

  const [membroEncontrado, permissoesGrupo, inscricoesRes] = await Promise.all([
    obterMembroDoGrupo(jogo.grupo_id, sessaoRes.dados.id),
    obterPermissoesDoGrupo(jogo.grupo_id),
    db
      .from("inscricoes")
      .select(
        "id, membro_id, eh_convidado, convidado_nome, tipo, ordem, status_pagamento, prazo_pagamento, com_advertencia, membros!inscricoes_membro_id_fkey(apelido)",
      )
      .eq("jogo_id", jogo.id)
      .eq("situacao", "ativa"),
  ]);

  const auth = verificarPermissaoAcaoMembro(
    sessaoRes.dados,
    membroEncontrado,
    permissoesGrupo,
    "lista.controle",
  );
  if (!auth.ok) return auth.resposta;

  const { data: inscricoesAtivas, error: erroInsc } = inscricoesRes;
  if (erroInsc) return jsonErro("falha_banco", 500, undefined, erroInsc);

  const grupoRel = jogo.grupos
    ? Array.isArray(jogo.grupos)
      ? jogo.grupos[0]
      : jogo.grupos
    : null;

  const configGrupo = extrairConfigGrupo(grupoRel?.config);
  const limites = calcularLimitesListaGrupo(configGrupo);

  const todas = (inscricoesAtivas ?? []) as InscricaoSuplenteRow[];
  const titularesAtivos = todas.filter((i) => i.tipo === "titular");
  const suplentesOrdenados = ordenarFilaSuplentes(
    todas.filter((i) => i.tipo === "suplente"),
  );

  const vagasDisponiveis = Math.max(
    0,
    limites.vagasTitulares - titularesAtivos.length,
  );

  if (vagasDisponiveis === 0) {
    return jsonErro(
      "A lista de titulares já está completa.",
      409,
      "titulares_lotados",
    );
  }

  if (suplentesOrdenados.length === 0) {
    return jsonErro(
      "Não há suplentes na fila para promover.",
      409,
      "sem_suplentes",
    );
  }

  const selecionados = suplentesOrdenados.slice(0, vagasDisponiveis);
  const maiorOrdemTitular = titularesAtivos.reduce(
    (max, item) => Math.max(max, item.ordem),
    0,
  );

  const agora = new Date();
  const fuso = grupoRel?.fuso || "America/Sao_Paulo";
  const rodada = calcularRodadaAtual(
    new Date(jogo.data_hora),
    grupoRel?.config,
    fuso,
  );
  const promovidoEmIso = agora.toISOString();

  const resultados = await Promise.all(
    selecionados.map(async (insc, idx) => {
      const novaOrdem = maiorOrdemTitular + idx + 1;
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

      const { data: atualizada, error: erroUpdate } = await db
        .from("inscricoes")
        .update({
          tipo: "titular",
          ordem: novaOrdem,
          promovido_em: promovidoEmIso,
          prazo_pagamento: novoPrazo,
        })
        .eq("id", insc.id)
        .eq("situacao", "ativa")
        .eq("tipo", "suplente")
        .select("id, tipo, ordem, promovido_em, prazo_pagamento")
        .maybeSingle();

      if (erroUpdate || !atualizada) return null;

      const membroRel = Array.isArray(insc.membros)
        ? insc.membros[0]
        : insc.membros;
      const apelido = insc.eh_convidado
        ? `${insc.convidado_nome || "Convidado"} (convidado)`
        : membroRel?.apelido || "Suplente";

      return {
        inscricao: atualizada,
        apelido,
        ordemAnterior: insc.ordem,
        jaConfirmado,
        pagamentoLocal: insc.status_pagamento === "local",
      };
    }),
  );

  const promovidos = resultados.filter(
    (r): r is NonNullable<typeof r> => r !== null,
  );

  if (promovidos.length === 0) {
    return jsonErro(
      "Nenhum suplente pôde ser promovido (já promovidos ou removidos).",
      409,
    );
  }

  after(async () => {
    try {
      await registrarLog({
        grupoId: jogo.grupo_id,
        usuarioId: auth.dados.usuario.id,
        acao: "suplentes_promovidos_lote",
        entidade: "jogos",
        entidadeId: jogo.id,
        antes: {
          quantidade_suplentes: suplentesOrdenados.length,
          vagas_disponiveis: vagasDisponiveis,
        },
        depois: {
          promovidos_total: promovidos.length,
          promovidos: promovidos.map((p) => ({
            inscricao_id: p.inscricao.id,
            apelido: p.apelido,
            ordem_anterior: p.ordemAnterior,
            nova_ordem: p.inscricao.ordem,
            prazo_pagamento: p.inscricao.prazo_pagamento,
          })),
        },
      });

      if (promovidos.length === 1) {
        const unico = promovidos[0];
        const statusPagamentoTexto = unico.jaConfirmado
          ? "Presença já confirmada."
          : "Acesse o app para confirmar o pagamento dentro do prazo.";

        await criarAvisoENotificar({
          grupoId: jogo.grupo_id,
          tipo: "suplente_promovido",
          tituloPush: "Vaga liberada na lista!",
          texto: `🔄 ${unico.apelido} foi promovido(a) da suplência para a lista titular da partida! ${statusPagamentoTexto}`,
          urlPush: `/minha-inscricao?grupoId=${jogo.grupo_id}`,
          variaveisTemplate: {
            jogador: unico.apelido,
            status_pagamento: statusPagamentoTexto,
            pagamento_confirmado: unico.jaConfirmado ? "1" : "0",
            pagamento_local: unico.pagamentoLocal ? "1" : "0",
          },
        });
      } else {
        const nomes = promovidos.map((p) => p.apelido).join(", ");
        const todosConfirmados = promovidos.every((p) => p.jaConfirmado);
        const statusPagamentoTexto = todosConfirmados
          ? "Presenças já confirmadas."
          : "Quem estiver com Pix pendente deve confirmar o pagamento no app dentro do prazo.";

        await criarAvisoENotificar({
          grupoId: jogo.grupo_id,
          tipo: "suplente_promovido",
          tituloPush: `${promovidos.length} suplentes promovidos!`,
          texto: `🔄 ${promovidos.length} suplentes foram promovidos para a lista titular: ${nomes}. ${statusPagamentoTexto}`,
          urlPush: `/lista?grupoId=${jogo.grupo_id}`,
          variaveisTemplate: {
            jogador: nomes,
            status_pagamento: statusPagamentoTexto,
            pagamento_confirmado: todosConfirmados ? "1" : "0",
            pagamento_local: todosConfirmados ? "1" : "0",
          },
        });
      }
    } catch {
      // Não bloqueia resposta em caso de falha de log/push
    }
  });

  return jsonOk({
    ok: true,
    totalPromovidos: promovidos.length,
    restantesNaFila: Math.max(0, suplentesOrdenados.length - promovidos.length),
    inscricoes: promovidos.map((p) => p.inscricao),
  });
}
