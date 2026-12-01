import { criarEventoPartidaSchema } from "@/src/schemas/partidas";
import { getDb } from "@/src/server/db";
import { exigirPermissaoGrupo, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

export async function POST(
  request: Request,
  context: { params: Promise<{ partidaId: string }> },
) {
  const { partidaId } = await context.params;
  const db = getDb();

  const { data: partida, error } = await db
    .from("partidas")
    .select("*, jogos!inner(grupo_id)")
    .eq("id", partidaId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!partida) return jsonErro("partida_nao_encontrada", 404);
  if (partida.status === "encerrada") {
    return jsonErro("A partida já está encerrada.", 409, "ja_encerrada");
  }

  const jogo = Array.isArray(partida.jogos) ? partida.jogos[0] : partida.jogos;
  const auth = await exigirPermissaoGrupo(jogo.grupo_id, "fiscal");
  if (!auth.ok) return auth.resposta;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = criarEventoPartidaSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  const {
    tipo,
    time_beneficiado,
    autor_inscricao_id,
    assistencia_inscricao_id,
    segundo_partida,
  } = parsed.data;

  if (
    time_beneficiado !== partida.time_casa &&
    time_beneficiado !== partida.time_visitante
  ) {
    return jsonErro("Time não está nesta partida.", 400, "time_invalido");
  }

  let segundos = segundo_partida;
  if (segundos === undefined) {
    const base = Number(partida.segundos_acumulados) || 0;
    const delta =
      partida.status === "em_andamento" && partida.retomada_em
        ? Math.max(
            0,
            Math.floor(
              (Date.now() - new Date(partida.retomada_em).getTime()) / 1000,
            ),
          )
        : 0;
    segundos = base + delta;
  }

  const { data: evento, error: erroEv } = await db
    .from("partida_eventos")
    .insert({
      partida_id: partidaId,
      tipo,
      time_beneficiado,
      autor_inscricao_id: autor_inscricao_id ?? null,
      assistencia_inscricao_id: assistencia_inscricao_id ?? null,
      segundo_partida: segundos,
      criado_por: auth.dados.usuario.id,
    })
    .select("*")
    .single();

  if (erroEv || !evento) {
    return jsonErro("Não foi possível registrar o gol.", 500, "falha_banco");
  }

  const novosGolsCasa =
    Number(partida.gols_casa) + (time_beneficiado === partida.time_casa ? 1 : 0);
  const novosGolsVis =
    Number(partida.gols_visitante) +
    (time_beneficiado === partida.time_visitante ? 1 : 0);

  await db
    .from("partidas")
    .update({
      gols_casa: novosGolsCasa,
      gols_visitante: novosGolsVis,
    })
    .eq("id", partidaId);

  const limiteGols = partida.limite_gols ? Number(partida.limite_gols) : null;
  const atingiuLimiteGols =
    limiteGols !== null &&
    (novosGolsCasa >= limiteGols || novosGolsVis >= limiteGols);

  await registrarLog({
    grupoId: jogo.grupo_id,
    usuarioId: auth.dados.usuario.id,
    acao: "partida_gol_registrado",
    entidade: "partida_eventos",
    entidadeId: evento.id,
    depois: {
      partida_id: partidaId,
      tipo,
      time_beneficiado,
      placar: `${novosGolsCasa}x${novosGolsVis}`,
    },
  });

  return jsonOk(
    {
      ok: true,
      evento,
      gols_casa: novosGolsCasa,
      gols_visitante: novosGolsVis,
      atingiuLimiteGols,
    },
    201,
  );
}
