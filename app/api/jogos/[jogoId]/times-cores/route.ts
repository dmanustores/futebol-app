import { after } from "next/server";
import {
  extrairNomesTimesJogo,
  normalizarNomeColete,
  type NomesTimesJogo,
} from "@/src/domain/coletes";
import { atualizarNomesTimesJogoSchema } from "@/src/schemas/partidas";
import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

/**
 * PATCH /api/jogos/[jogoId]/times-cores
 * Define ou altera as cores/nomes de coletes atribuídos aos times A, B e C no jogo.
 * Permitido para ADM, FISCAL e superadmin.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ jogoId: string }> },
) {
  const { jogoId } = await context.params;
  const db = getDb();

  const { data: jogo, error } = await db
    .from("jogos")
    .select("id, grupo_id, nomes_times")
    .eq("id", jogoId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  const [auth, partidaRes] = await Promise.all([
    exigirPermissaoAcao(jogo.grupo_id, "col.gerenciar"),
    db
      .from("partidas")
      .select("id")
      .eq("jogo_id", jogoId)
      .limit(1)
      .maybeSingle(),
  ]);

  if (!auth.ok) return auth.resposta;
  if (partidaRes.error) return jsonErro("falha_banco", 500);
  if (partidaRes.data) {
    return jsonErro(
      "As cores dos times não podem mais ser alteradas após o início da primeira partida.",
      409,
      "cores_bloqueadas_partida_iniciada",
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("JSON inválido.", 400, "json_invalido");
  }

  const parsed = atualizarNomesTimesJogoSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "Dados inválidos.",
      400,
      "validacao",
    );
  }

  const novoMapa: NomesTimesJogo = {};
  const nomesUsados = new Set<string>();

  for (const letra of ["A", "B", "C", "D"] as const) {
    const item = parsed.data[letra];
    if (item && item.nome.trim()) {
      const norm = normalizarNomeColete(item.nome);
      if (nomesUsados.has(norm)) {
        return jsonErro(
          "Escolha cores diferentes para cada time.",
          400,
          "cor_duplicada",
        );
      }
      nomesUsados.add(norm);
      novoMapa[letra] = {
        nome: item.nome.trim(),
        cor_hex: item.cor_hex,
      };
    }
  }

  const antes = extrairNomesTimesJogo(jogo.nomes_times);

  const { error: erroUpdate } = await db
    .from("jogos")
    .update({ nomes_times: novoMapa })
    .eq("id", jogoId);

  if (erroUpdate) {
    return jsonErro("Não foi possível salvar os nomes dos times.", 500);
  }

  after(async () => {
    await registrarLog({
      grupoId: jogo.grupo_id,
      usuarioId: auth.dados.usuario.id,
      acao: "times_cores_atualizados",
      entidade: "jogos",
      entidadeId: jogoId,
      antes,
      depois: novoMapa,
    });
  });

  return jsonOk({ ok: true, nomesTimes: novoMapa });
}
