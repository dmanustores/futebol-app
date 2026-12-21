import { after } from "next/server";
import { z } from "zod";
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

const aprovarPixManualSchema = z.object({
  observacao: z
    .string()
    .trim()
    .max(200, "Observação muito longa (máximo 200 caracteres).")
    .optional(),
});

/**
 * POST /api/inscricoes/[inscricaoId]/aprovar-pix
 * Somente ADM ou Superadmin aprova manualmente um Pix pendente/contestado
 * quando o jogador não consegue enviar o comprovante pelo app.
 * Registra em `pagamentos` (sem arquivo) para entrar no Financeiro e Caixa Mensal.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ inscricaoId: string }> },
) {
  try {
    const { inscricaoId } = await context.params;

  let observacao: string | undefined;
  try {
    const texto = await request.text();
    if (texto.trim()) {
      const parsed = aprovarPixManualSchema.safeParse(JSON.parse(texto));
      if (!parsed.success) {
        return jsonErro(
          parsed.error.issues[0]?.message ?? "Dados inválidos.",
          400,
          "validacao",
        );
      }
      observacao = parsed.data.observacao || undefined;
    }
  } catch {
    return jsonErro("JSON inválido.", 400, "json_invalido");
  }

  const db = getDb();
  const [inscRes, sessaoRes] = await Promise.all([
    db
      .from("inscricoes")
      .select(
        "id, jogo_id, membro_id, tipo, eh_convidado, convidado_nome, situacao, status_pagamento, jogos!inner(id, grupo_id, valor)",
      )
      .eq("id", inscricaoId)
      .maybeSingle(),
    exigirSessao(),
  ]);

  if (!sessaoRes.ok) return sessaoRes.resposta;
  const { data: insc, error: erroBusca } = inscRes;
  if (erroBusca) return jsonErro("falha_banco", 500);
  if (!insc || insc.situacao !== "ativa") {
    return jsonErro("Inscrição ativa não encontrada.", 404, "nao_encontrada");
  }

  const jogo = Array.isArray(insc.jogos) ? insc.jogos[0] : insc.jogos;
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  if (insc.tipo !== "titular") {
    return jsonErro(
      "Apenas jogadores na lista de titulares podem ter pagamento Pix aprovado. Suplentes só pagam caso sejam promovidos.",
      409,
      "suplente_nao_paga",
    );
  }

  if (!["pendente", "contestado"].includes(insc.status_pagamento)) {
    return jsonErro(
      "Esta inscrição não está com pagamento Pix pendente ou contestado.",
      409,
      "status_nao_pendente",
    );
  }

  const [membroEncontrado, permissoesGrupo, pagAtivoRes] = await Promise.all([
    obterMembroDoGrupo(jogo.grupo_id, sessaoRes.dados.id),
    obterPermissoesDoGrupo(jogo.grupo_id),
    db
      .from("pagamentos")
      .select("id")
      .eq("inscricao_id", inscricaoId)
      .eq("estornado", false)
      .eq("contestado", false)
      .maybeSingle(),
  ]);

  const auth = verificarPermissaoAcaoMembro(
    sessaoRes.dados,
    membroEncontrado,
    permissoesGrupo,
    "fin.aprovar_pix",
  );
  if (!auth.ok) return auth.resposta;

  const agoraIso = new Date().toISOString();
  const valorJogo = Number(jogo.valor);

  const [pagInsertRes, inscUpdateRes] = await Promise.all([
    !pagAtivoRes.data
      ? db.from("pagamentos").insert({
          inscricao_id: inscricaoId,
          valor: valorJogo,
          codigo_transacao: "APROVACAO_MANUAL_ADM",
          data_hora_pix: agoraIso,
          comprovante_path: null,
          enviado_por: auth.dados.usuario.id,
        })
      : Promise.resolve({ error: null }),
    db
      .from("inscricoes")
      .update({
        forma_pagamento: "pix",
        status_pagamento: "pago",
        prazo_pagamento: null,
      })
      .eq("id", inscricaoId)
      .eq("situacao", "ativa"),
  ]);

  if (pagInsertRes.error) {
    return jsonErro(
      "Não foi possível registrar o pagamento no financeiro.",
      500,
      "falha_banco",
    );
  }

  if (inscUpdateRes.error) return jsonErro("falha_banco", 500);

  after(async () => {
    await registrarLog({
      grupoId: jogo.grupo_id,
      usuarioId: auth.dados.usuario.id,
      acao: "pix_aprovado_manualmente_adm",
      entidade: "inscricoes",
      entidadeId: inscricaoId,
      antes: { status_pagamento: insc.status_pagamento },
      depois: {
        status_pagamento: "pago",
        valor: valorJogo,
        ...(observacao ? { observacao } : {}),
      },
    });
  });

  return jsonOk({ ok: true });
  } catch (err) {
    return jsonErro("erro_interno", 500, "erro_interno", err);
  }
}
