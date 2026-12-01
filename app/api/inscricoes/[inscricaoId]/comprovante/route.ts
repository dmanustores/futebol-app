import { registrarComprovanteSchema } from "@/src/schemas/pagamentos";
import { getDb } from "@/src/server/db";
import { exigirSessao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

/**
 * POST /api/inscricoes/[inscricaoId]/comprovante
 * PRD 6.2: o próprio jogador registra código da transação, data/hora do Pix e arquivo.
 * Ao enviar, a inscrição passa para `pago` imediatamente, sem depender de aprovação do ADM.
 */
export async function POST(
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

  const parsed = registrarComprovanteSchema.safeParse(body);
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
      "id, jogo_id, situacao, forma_pagamento, status_pagamento, membros!inner(usuario_id, grupo_id), jogos!inner(id, valor)",
    )
    .eq("id", inscricaoId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!insc || insc.situacao !== "ativa") {
    return jsonErro("inscricao_nao_encontrada", 404);
  }

  const membro = Array.isArray(insc.membros) ? insc.membros[0] : insc.membros;
  const jogo = Array.isArray(insc.jogos) ? insc.jogos[0] : insc.jogos;

  if (membro.usuario_id !== auth.dados.id) {
    return jsonErro("sem_permissao", 403);
  }

  if (insc.forma_pagamento !== "pix") {
    return jsonErro(
      "Sua inscrição não está marcada como Pix.",
      409,
      "forma_nao_pix",
    );
  }

  const prefixoEsperado = `${membro.grupo_id}/${insc.jogo_id}/${inscricaoId}/`;
  if (!parsed.data.comprovante_path.startsWith(prefixoEsperado)) {
    return jsonErro("Caminho do comprovante inválido.", 400, "path_invalido");
  }

  const dataHoraPixIso = new Date(parsed.data.data_hora_pix).toISOString();

  const { data: pagamento, error: erroInsert } = await db
    .from("pagamentos")
    .insert({
      inscricao_id: inscricaoId,
      valor: Number(jogo.valor),
      codigo_transacao: parsed.data.codigo_transacao,
      data_hora_pix: dataHoraPixIso,
      comprovante_path: parsed.data.comprovante_path,
      enviado_por: auth.dados.id,
    })
    .select("id, valor, codigo_transacao, data_hora_pix, criado_em")
    .single();

  if (erroInsert || !pagamento) {
    return jsonErro("Não foi possível registrar o comprovante.", 500, "falha_banco");
  }

  const { error: erroUpdate } = await db
    .from("inscricoes")
    .update({ status_pagamento: "pago" })
    .eq("id", inscricaoId);

  if (erroUpdate) return jsonErro("falha_banco", 500);

  await registrarLog({
    grupoId: membro.grupo_id,
    usuarioId: auth.dados.id,
    acao: "comprovante_enviado",
    entidade: "pagamentos",
    entidadeId: pagamento.id,
    antes: { status_pagamento: insc.status_pagamento },
    depois: {
      status_pagamento: "pago",
      codigo_transacao: pagamento.codigo_transacao,
      valor: Number(pagamento.valor),
    },
  });

  return jsonOk({ ok: true, pagamento }, 201);
}
