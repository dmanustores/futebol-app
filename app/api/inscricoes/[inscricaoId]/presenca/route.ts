import {
  dentroPrazoPresenca,
  faltaGeraAdvertenciaAutomatica,
} from "@/src/domain/presenca";
import { marcarPresencaSchema } from "@/src/schemas/presenca";
import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

const MOTIVO_AUTO = "Falta com pagamento no local";

/**
 * PATCH /api/inscricoes/[inscricaoId]/presenca
 * PRD 8: Fiscal, ADM ou superadmin marca 'presente' ou 'falta' até quarta 23:59.
 * Falta de quem marcou pagamento no local gera advertência automática.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ inscricaoId: string }> },
) {
  const { inscricaoId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = marcarPresencaSchema.safeParse(body);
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
      "id, jogo_id, membro_id, tipo, situacao, status_pagamento, presenca, jogos!inner(id, grupo_id, data_hora)",
    )
    .eq("id", inscricaoId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!insc || insc.situacao !== "ativa" || insc.tipo !== "titular") {
    return jsonErro(
      "Somente titulares ativos podem receber marcação de presença.",
      404,
      "titular_nao_encontrado",
    );
  }

  const jogo = Array.isArray(insc.jogos) ? insc.jogos[0] : insc.jogos;
  const auth = await exigirPermissaoAcao(jogo.grupo_id, "tela.presenca");
  if (!auth.ok) return auth.resposta;

  const { data: grupo } = await db
    .from("grupos")
    .select("fuso")
    .eq("id", jogo.grupo_id)
    .single();

  const agora = new Date();
  const fuso = grupo?.fuso || "America/Sao_Paulo";

  if (!dentroPrazoPresenca(new Date(jogo.data_hora), agora, fuso)) {
    return jsonErro(
      "O prazo para marcar presença (quarta-feira às 23:59) já encerrou.",
      403,
      "prazo_presenca_encerrado",
    );
  }

  const novaPresenca = parsed.data.presenca;
  const { error: erroUpdate } = await db
    .from("inscricoes")
    .update({ presenca: novaPresenca })
    .eq("id", inscricaoId);

  if (erroUpdate) return jsonErro("falha_banco", 500);

  await registrarLog({
    grupoId: jogo.grupo_id,
    usuarioId: auth.dados.usuario.id,
    acao: "presenca_marcada",
    entidade: "inscricoes",
    entidadeId: inscricaoId,
    antes: { presenca: insc.presenca },
    depois: { presenca: novaPresenca },
  });

  let advertenciaGerada = false;

  if (
    novaPresenca === "falta" &&
    faltaGeraAdvertenciaAutomatica(insc.status_pagamento)
  ) {
    const { data: existente } = await db
      .from("advertencias")
      .select("id")
      .eq("membro_id", insc.membro_id)
      .eq("jogo_id", insc.jogo_id)
      .eq("ativa", true)
      .maybeSingle();

    if (!existente) {
      const { data: adv } = await db
        .from("advertencias")
        .insert({
          membro_id: insc.membro_id,
          jogo_id: insc.jogo_id,
          motivo: MOTIVO_AUTO,
          ativa: true,
        })
        .select("id")
        .single();

      if (adv) {
        advertenciaGerada = true;
        await registrarLog({
          grupoId: jogo.grupo_id,
          usuarioId: auth.dados.usuario.id,
          acao: "advertencia_aplicada_automaticamente",
          entidade: "advertencias",
          entidadeId: adv.id,
          depois: {
            membro_id: insc.membro_id,
            jogo_id: insc.jogo_id,
            motivo: MOTIVO_AUTO,
          },
        });
      }
    }
  } else if (novaPresenca === "presente" && insc.presenca === "falta") {
    // Se corrigiu de falta para presente, revoga a advertência automática gerada para este jogo
    const { data: autoAdv } = await db
      .from("advertencias")
      .update({
        ativa: false,
        revogada_por: auth.dados.usuario.id,
      })
      .eq("membro_id", insc.membro_id)
      .eq("jogo_id", insc.jogo_id)
      .eq("motivo", MOTIVO_AUTO)
      .eq("ativa", true)
      .select("id");

    for (const item of autoAdv ?? []) {
      await registrarLog({
        grupoId: jogo.grupo_id,
        usuarioId: auth.dados.usuario.id,
        acao: "advertencia_revogada_correcao_presenca",
        entidade: "advertencias",
        entidadeId: item.id,
      });
    }
  }

  return jsonOk({
    ok: true,
    presenca: novaPresenca,
    advertenciaGerada,
  });
}
