import { calcularRodadaAtual } from "@/src/domain/cronograma";
import { podeTrocarFormaPagamento } from "@/src/domain/pagamento";
import { normalizarFormasPagamentoAceitas } from "@/src/schemas/grupos";
import { trocarFormaPagamentoSchema } from "@/src/schemas/pagamentos";
import { ehModoJogadorSimulado } from "@/src/server/auth/sessao";
import { executarEmBackground } from "@/src/server/background";
import { getDb } from "@/src/server/db";
import {
  construirContextoPermissaoGrupo,
  exigirSessao,
  jsonErro,
  jsonOk,
  obterMembroDoGrupo,
  obterPermissoesDoGrupo,
} from "@/src/server/guards";
import { temPermissaoGestao } from "@/src/domain/permissoes";
import { registrarLog } from "@/src/server/logs";

/**
 * PATCH /api/inscricoes/[inscricaoId]/forma-pagamento
 * PRD 6.2 e 20: o jogador pode trocar a forma de pagamento até o prazo da própria inscrição.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ inscricaoId: string }> },
) {
  try {
    const { inscricaoId } = await context.params;
  const db = getDb();

  const [auth, bodyRes, inscRes] = await Promise.all([
    exigirSessao(),
    request.json().catch(() => null),
    db
      .from("inscricoes")
      .select(
        "id, tipo, situacao, eh_convidado, forma_pagamento, status_pagamento, prazo_pagamento, membro:membros!inscricoes_membro_id_fkey(usuario_id, grupo_id), jogos!inner(id, data_hora, status, grupos!inner(fuso, config))",
      )
      .eq("id", inscricaoId)
      .maybeSingle(),
  ]);

  if (!auth.ok) return auth.resposta;
  if (!bodyRes) return jsonErro("json_invalido", 400);

  const parsed = trocarFormaPagamentoSchema.safeParse(bodyRes);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  if (inscRes.error) return jsonErro("falha_banco", 500);
  const insc = inscRes.data;
  if (!insc) return jsonErro("inscricao_nao_encontrada", 404);

  if (insc.eh_convidado) {
    return jsonErro(
      "Convidados possuem pagamento obrigatório via Pix.",
      409,
      "convidado_somente_pix",
    );
  }

  const membro = Array.isArray(insc.membro) ? insc.membro[0] : insc.membro;
  const jogo = Array.isArray(insc.jogos) ? insc.jogos[0] : insc.jogos;

  if (!membro) {
    return jsonErro("inscricao_nao_encontrada", 404);
  }

  const ehDono = membro.usuario_id === auth.dados.id;
  let ehAdm = auth.dados.is_superadmin;
  if (!ehAdm && !ehModoJogadorSimulado(auth.dados)) {
    const [membroSolicitante, permissoesGrupo] = await Promise.all([
      obterMembroDoGrupo(membro.grupo_id, auth.dados.id),
      obterPermissoesDoGrupo(membro.grupo_id),
    ]);
    ehAdm = temPermissaoGestao(
      construirContextoPermissaoGrupo(
        auth.dados,
        membroSolicitante,
        permissoesGrupo,
      ),
      "lista.inscritos",
    );
  }

  if (!ehDono && !ehAdm) {
    return jsonErro("sem_permissao", 403);
  }

  if (insc.situacao !== "ativa") {
    return jsonErro(
      "Esta inscrição não está mais ativa.",
      409,
      "inscricao_inativa",
    );
  }

  if (insc.status_pagamento === "mensalista") {
    return jsonErro(
      "Esta inscrição é de mensalista e não requer cobrança avulsa.",
      409,
      "inscricao_mensalista",
    );
  }

  if (insc.status_pagamento === "pago") {
    return jsonErro(
      "Esta inscrição já está paga. Faça um estorno no Financeiro antes de alterar.",
      409,
      "inscricao_ja_paga",
    );
  }

  const grupoRel = Array.isArray(jogo.grupos) ? jogo.grupos[0] : jogo.grupos;
  const grupo = grupoRel as { fuso?: string | null; config?: unknown } | undefined;

  const agora = new Date();
  const rodada = calcularRodadaAtual(
    new Date(jogo.data_hora),
    grupo?.config,
    grupo?.fuso || "America/Sao_Paulo",
  );

  // Jogador comum respeita o prazo limite; ADM/Superadmin pode alterar a qualquer momento para destravar o jogo
  if (
    !ehAdm &&
    !podeTrocarFormaPagamento(
      {
        situacao: insc.situacao,
        tipo: insc.tipo as "titular" | "suplente",
        status_pagamento: insc.status_pagamento as
          | "pendente"
          | "pago"
          | "local"
          | "contestado",
        prazo_pagamento: insc.prazo_pagamento,
      },
      agora,
      rodada.dataHoraPrazoPagamento,
    )
  ) {
    return jsonErro(
      "Não é mais possível alterar a forma de pagamento desta inscrição.",
      409,
      "troca_pagamento_bloqueada",
    );
  }

  const novaForma = parsed.data.forma_pagamento;
  const formasAceitas = normalizarFormasPagamentoAceitas(
    (grupo?.config as Record<string, unknown> | undefined)
      ?.formas_pagamento_aceitas,
  );
  if (!formasAceitas.includes(novaForma)) {
    return jsonErro(
      "Esta forma de pagamento não está habilitada neste grupo.",
      400,
      "forma_pagamento_nao_aceita",
    );
  }

  const novoStatus = novaForma === "pix" ? "pendente" : "local";
  const novoPrazo =
    novaForma === "pix"
      ? (insc.prazo_pagamento ?? rodada.dataHoraPrazoPagamento.toISOString())
      : null;

  const { error: erroUpdate } = await db
    .from("inscricoes")
    .update({
      forma_pagamento: novaForma,
      status_pagamento: novoStatus,
      prazo_pagamento: novoPrazo,
    })
    .eq("id", inscricaoId);

  if (erroUpdate) return jsonErro("falha_banco", 500);

  await executarEmBackground("FORMA_PAGAMENTO_ALTERADA", async () => {
    await registrarLog({
      grupoId: membro.grupo_id,
      usuarioId: auth.dados.id,
      acao: ehAdm && !ehDono ? "forma_pagamento_alterada_adm" : "forma_pagamento_alterada",
      entidade: "inscricoes",
      entidadeId: inscricaoId,
      antes: {
        forma_pagamento: insc.forma_pagamento,
        status_pagamento: insc.status_pagamento,
      },
      depois: {
        forma_pagamento: novaForma,
        status_pagamento: novoStatus,
        por_adm: ehAdm && !ehDono,
      },
    });
  });

  return jsonOk({
    ok: true,
    forma_pagamento: novaForma,
    status_pagamento: novoStatus,
  });
  } catch (err) {
    return jsonErro("erro_interno", 500, "erro_interno", err);
  }
}
