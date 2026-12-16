import { after } from "next/server";
import { z } from "zod";
import { calcularRodadaAtual } from "@/src/domain/cronograma";
import { criarDataNoFuso, obterPartesNoFuso } from "@/src/domain/tempo";
import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

const prorrogarSchema = z.union([
  z.object({
    minutos: z.number().int().min(5).max(180),
  }),
  z.object({
    horario: z
      .string()
      .trim()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Informe um horário válido (HH:MM)."),
  }),
]);

/**
 * POST /api/jogos/[jogoId]/partidas/prorrogar
 * Prorroga o horário de término do jogo (+15 min, +30 min ou horário personalizado),
 * evitando o encerramento automático enquanto o grupo ainda está jogando.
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

  const parsed = prorrogarSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "Dados inválidos.",
      400,
      "validacao",
    );
  }

  const { data: jogo, error } = await db
    .from("jogos")
    .select(
      "id, grupo_id, data_hora, status, partidas_encerradas_em, fim_prorrogado_em, grupos!inner(fuso, config)",
    )
    .eq("id", jogoId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  const auth = await exigirPermissaoAcao(jogo.grupo_id, "part.operar");
  if (!auth.ok) return auth.resposta;

  if (jogo.partidas_encerradas_em || jogo.status === "encerrado") {
    return jsonErro(
      "O dia de partidas já foi encerrado.",
      409,
      "dia_ja_encerrado",
    );
  }

  const grupo = Array.isArray(jogo.grupos) ? jogo.grupos[0] : jogo.grupos;
  const fuso = grupo?.fuso || "America/Sao_Paulo";
  const dataInicio = new Date(jogo.data_hora as string);
  const rodada = calcularRodadaAtual(dataInicio, grupo?.config, fuso);

  const baseAtual = jogo.fim_prorrogado_em
    ? new Date(jogo.fim_prorrogado_em as string)
    : rodada.dataHoraFimJogo;

  let novoFim: Date;
  if ("minutos" in parsed.data) {
    const referencia =
      baseAtual.getTime() > Date.now() ? baseAtual : new Date();
    novoFim = new Date(referencia.getTime() + parsed.data.minutos * 60 * 1000);
  } else {
    const [hStr, mStr] = parsed.data.horario.split(":");
    const partes = obterPartesNoFuso(dataInicio, fuso);
    let cand = criarDataNoFuso(
      partes.ano,
      partes.mes,
      partes.dia,
      Number(hStr),
      Number(mStr),
      fuso,
    );
    if (cand.getTime() <= dataInicio.getTime()) {
      cand = new Date(cand.getTime() + 24 * 60 * 60 * 1000);
    }
    novoFim = cand;
  }

  const novoFimIso = novoFim.toISOString();
  const { error: erroUpd } = await db
    .from("jogos")
    .update({ fim_prorrogado_em: novoFimIso })
    .eq("id", jogoId);

  if (erroUpd) return jsonErro("falha_banco", 500);

  after(async () => {
    await registrarLog({
      grupoId: jogo.grupo_id,
      usuarioId: auth.dados.usuario.id,
      acao: "jogo_termino_prorrogado",
      entidade: "jogos",
      entidadeId: jogoId,
      antes: { fim_prorrogado_em: jogo.fim_prorrogado_em },
      depois: { fim_prorrogado_em: novoFimIso },
    });
  });

  return jsonOk({
    ok: true,
    fimJogoPrevistoIso: novoFimIso,
    fimProrrogado: true,
  });
}
