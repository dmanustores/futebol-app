import { after } from "next/server";
import {
  decidirProximaPartida,
  extrairConfigPartidas,
  type TimeLetra,
} from "@/src/domain/partidas";
import { atualizarPartidaSchema } from "@/src/schemas/partidas";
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

function calcularSegundosAtuais(partida: {
  status: string;
  segundos_acumulados: number;
  duracao_segundos?: number;
  retomada_em: string | null;
}): number {
  const base = Number(partida.segundos_acumulados) || 0;
  const limite = Number(partida.duracao_segundos) || Infinity;
  if (partida.status !== "em_andamento" || !partida.retomada_em) {
    return Math.min(base, limite);
  }
  const delta = Math.max(
    0,
    Math.floor((Date.now() - new Date(partida.retomada_em).getTime()) / 1000),
  );
  return Math.min(base + delta, limite);
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ partidaId: string }> },
) {
  try {
    const { partidaId } = await context.params;
  const db = getDb();

  const [partidaRes, sessaoRes] = await Promise.all([
    db
      .from("partidas")
      .select("*, jogos!inner(grupo_id, grupos!inner(config))")
      .eq("id", partidaId)
      .maybeSingle(),
    exigirSessao(),
  ]);

  if (!sessaoRes.ok) return sessaoRes.resposta;
  const { data: partida, error } = partidaRes;

  if (error) return jsonErro("falha_banco", 500);
  if (!partida) return jsonErro("partida_nao_encontrada", 404);

  const jogo = Array.isArray(partida.jogos) ? partida.jogos[0] : partida.jogos;
  const grupo = Array.isArray(jogo.grupos) ? jogo.grupos[0] : jogo.grupos;

  const [membro, permissoesGrupo] = await Promise.all([
    obterMembroDoGrupo(jogo.grupo_id, sessaoRes.dados.id),
    obterPermissoesDoGrupo(jogo.grupo_id),
  ]);
  const auth = verificarPermissaoAcaoMembro(
    sessaoRes.dados,
    membro,
    permissoesGrupo,
    "part.operar",
  );
  if (!auth.ok) return auth.resposta;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = atualizarPartidaSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro("dados_invalidos", 400, "validacao");
  }

  const agora = new Date().toISOString();
  const { acao, quemSaiManual } = parsed.data;

  if (partida.status === "encerrada") {
    return jsonErro("Esta partida já foi encerrada.", 409, "ja_encerrada");
  }

  if (acao === "pausar") {
    const segs = calcularSegundosAtuais(partida);
    const { error: erroPausar } = await db
      .from("partidas")
      .update({
        status: "pausada",
        segundos_acumulados: segs,
        retomada_em: null,
      })
      .eq("id", partidaId);
    if (erroPausar) return jsonErro("falha_banco", 500);
    return jsonOk({ ok: true, status: "pausada", segundos_acumulados: segs });
  }

  if (acao === "retomar") {
    const { error: erroRetomar } = await db
      .from("partidas")
      .update({
        status: "em_andamento",
        retomada_em: agora,
      })
      .eq("id", partidaId);
    if (erroRetomar) return jsonErro("falha_banco", 500);
    return jsonOk({ ok: true, status: "em_andamento", retomada_em: agora });
  }

  // Encerrar partida
  const cfg = extrairConfigPartidas(grupo?.config);
  const cfgObj =
    grupo?.config && typeof grupo.config === "object" && !Array.isArray(grupo.config)
      ? (grupo.config as Record<string, unknown>)
      : {};
  const quantidadeTimes =
    typeof cfgObj.quantidade_times === "number" &&
    Number.isInteger(cfgObj.quantidade_times) &&
    cfgObj.quantidade_times >= 2 &&
    cfgObj.quantidade_times <= 4
      ? cfgObj.quantidade_times
      : 3;
  const segs = calcularSegundosAtuais(partida);

  const decisao = decidirProximaPartida({
    timeCasa: partida.time_casa as TimeLetra,
    timeVisitante: partida.time_visitante as TimeLetra,
    golsCasa: Number(partida.gols_casa),
    golsVisitante: Number(partida.gols_visitante),
    timeDefensor: (partida.time_defensor as TimeLetra | null) ?? null,
    regraEmpate: cfg.regra_empate,
    quemSaiManual: quemSaiManual ?? null,
    quantidadeTimes,
  });

  const { error: erroEnc } = await db
    .from("partidas")
    .update({
      status: "encerrada",
      segundos_acumulados: segs,
      retomada_em: null,
      encerrada_em: agora,
      vencedor: decisao.vencedor,
      proximo_fora: decisao.quemSai,
    })
    .eq("id", partidaId);

  if (erroEnc) return jsonErro("falha_banco", 500);

  after(async () => {
    await registrarLog({
      grupoId: jogo.grupo_id,
      usuarioId: auth.dados.usuario.id,
      acao: "partida_encerrada",
      entidade: "partidas",
      entidadeId: partidaId,
      depois: {
        placar: `${partida.time_casa} ${partida.gols_casa} x ${partida.gols_visitante} ${partida.time_visitante}`,
        vencedor: decisao.vencedor,
        quem_sai: decisao.quemSai,
      },
    });
  });

  return jsonOk({ ok: true, status: "encerrada", decisao });
  } catch (err) {
    return jsonErro("erro_interno", 500, "erro_interno", err);
  }
}
