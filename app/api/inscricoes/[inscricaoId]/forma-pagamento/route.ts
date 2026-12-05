import { calcularRodadaAtual } from "@/src/domain/cronograma";
import { podeTrocarFormaPagamento } from "@/src/domain/pagamento";
import { normalizarFormasPagamentoAceitas } from "@/src/schemas/grupos";
import { trocarFormaPagamentoSchema } from "@/src/schemas/pagamentos";
import { getDb } from "@/src/server/db";
import { exigirSessao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

/**
 * PATCH /api/inscricoes/[inscricaoId]/forma-pagamento
 * PRD 6.2 e 20: o jogador pode trocar a forma de pagamento até o prazo da própria inscrição.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ inscricaoId: string }> },
) {
  const auth = await exigirSessao();
  if (!auth.ok) return auth.resposta;

  const { inscricaoId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = trocarFormaPagamentoSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  const db = getDb();
  const { data: insc, error } = await db
    .from("inscricoes")
    .select(
      "id, tipo, situacao, eh_convidado, forma_pagamento, status_pagamento, prazo_pagamento, membro:membros!inscricoes_membro_id_fkey(usuario_id, grupo_id), jogos!inner(id, data_hora, status)",
    )
    .eq("id", inscricaoId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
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

  if (!membro || membro.usuario_id !== auth.dados.id) {
    return jsonErro("sem_permissao", 403);
  }

  const { data: grupo } = await db
    .from("grupos")
    .select("fuso, config")
    .eq("id", membro.grupo_id)
    .single();

  const agora = new Date();
  const rodada = calcularRodadaAtual(
    new Date(jogo.data_hora),
    grupo?.config,
    grupo?.fuso || "America/Sao_Paulo",
  );

  if (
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

  const novoStatus =
    novaForma === "pix" ? "pendente" : "local";

  const { error: erroUpdate } = await db
    .from("inscricoes")
    .update({
      forma_pagamento: novaForma,
      status_pagamento: novoStatus,
    })
    .eq("id", inscricaoId);

  if (erroUpdate) return jsonErro("falha_banco", 500);

  await registrarLog({
    grupoId: membro.grupo_id,
    usuarioId: auth.dados.id,
    acao: "forma_pagamento_alterada",
    entidade: "inscricoes",
    entidadeId: inscricaoId,
    antes: {
      forma_pagamento: insc.forma_pagamento,
      status_pagamento: insc.status_pagamento,
    },
    depois: {
      forma_pagamento: novaForma,
      status_pagamento: novoStatus,
    },
  });

  return jsonOk({
    ok: true,
    forma_pagamento: novaForma,
    status_pagamento: novoStatus,
  });
}
