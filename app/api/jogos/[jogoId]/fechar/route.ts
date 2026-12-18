import { z } from "zod";
import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import { exigirNenhumaPartidaIniciada } from "@/src/server/sorteio";

const fecharListaSchema = z
  .object({
    acao: z.enum(["fechar", "reabrir"]).optional(),
  })
  .optional();

/**
 * POST /api/jogos/[jogoId]/fechar
 * Somente ADM, Fiscal ou Superadmin.
 * Permite fechar a lista manualmente antes do horário/lotação ou reabri-la manualmente.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ jogoId: string }> },
) {
  const { jogoId } = await context.params;

  let body: unknown = undefined;
  try {
    const texto = await request.text();
    if (texto.trim()) {
      body = JSON.parse(texto);
    }
  } catch {
    return jsonErro("JSON inválido.", 400, "json_invalido");
  }

  const parsed = fecharListaSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro("Dados inválidos.", 400, "validacao");
  }

  const db = getDb();
  const { data: jogo, error } = await db
    .from("jogos")
    .select("id, grupo_id, status, fechado_manual")
    .eq("id", jogoId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  const auth = await exigirPermissaoAcao(jogo.grupo_id, "lista.controle");
  if (!auth.ok) return auth.resposta;

  const acao =
    parsed.data?.acao ?? (jogo.status === "fechado" ? "reabrir" : "fechar");

  if (acao === "fechar") {
    if (jogo.status !== "aberto") {
      return jsonErro(
        "Só é possível fechar manualmente uma lista que esteja aberta.",
        409,
        "status_invalido",
      );
    }

    const { data: atualizado, error: erroUpdate } = await db
      .from("jogos")
      .update({
        status: "fechado",
        fechado_manual: true,
      })
      .eq("id", jogoId)
      .eq("status", "aberto")
      .select("id, status, fechado_manual")
      .maybeSingle();

    if (erroUpdate) return jsonErro("falha_banco", 500);
    if (!atualizado) {
      return jsonErro("Não foi possível fechar a lista agora.", 409);
    }

    await registrarLog({
      grupoId: jogo.grupo_id,
      usuarioId: auth.dados.usuario.id,
      acao: "lista_fechada_manual",
      entidade: "jogos",
      entidadeId: jogoId,
      antes: { status: jogo.status, fechado_manual: jogo.fechado_manual },
      depois: { status: "fechado", fechado_manual: true },
    });

    return jsonOk({ ok: true, jogo: atualizado });
  }

  if (jogo.status !== "fechado") {
    return jsonErro(
      "Só é possível reabrir uma lista que esteja fechada.",
      409,
      "status_invalido",
    );
  }

  const travaPartida = await exigirNenhumaPartidaIniciada(jogoId);
  if (!travaPartida.ok) return travaPartida.resposta;

  const { data: atualizado, error: erroUpdate } = await db
    .from("jogos")
    .update({
      status: "aberto",
      fechado_manual: false,
    })
    .eq("id", jogoId)
    .eq("status", "fechado")
    .select("id, status, fechado_manual")
    .maybeSingle();

  if (erroUpdate) return jsonErro("falha_banco", 500);
  if (!atualizado) {
    return jsonErro("Não foi possível reabrir a lista agora.", 409);
  }

  await registrarLog({
    grupoId: jogo.grupo_id,
    usuarioId: auth.dados.usuario.id,
    acao: "lista_reaberta_manual",
    entidade: "jogos",
    entidadeId: jogoId,
    antes: { status: jogo.status, fechado_manual: jogo.fechado_manual },
    depois: { status: "aberto", fechado_manual: false },
  });

  return jsonOk({ ok: true, jogo: atualizado });
}
