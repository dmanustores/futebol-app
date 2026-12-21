import { after } from "next/server";
import {
  decidirProximaPartida,
  extrairConfigPartidas,
  type TimeLetra,
} from "@/src/domain/partidas";
import { criarEventoPartidaSchema } from "@/src/schemas/partidas";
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

export async function POST(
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
  if (partida.status === "encerrada") {
    return jsonErro("A partida já está encerrada.", 409, "ja_encerrada");
  }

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
    idempotency_key,
  } = parsed.data;

  const chaveIdempotencia =
    idempotency_key ??
    request.headers.get("x-idempotency-key")?.trim() ??
    null;

  if (
    time_beneficiado !== partida.time_casa &&
    time_beneficiado !== partida.time_visitante
  ) {
    return jsonErro("Time não está nesta partida.", 400, "time_invalido");
  }

  const limiteDuracao = Number(partida.duracao_segundos) || Infinity;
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
    segundos = Math.min(base + delta, limiteDuracao);
  } else {
    segundos = Math.min(segundos, limiteDuracao);
  }

  const { data: rpcData, error: erroRpc } = await db.rpc(
    "registrar_evento_partida",
    {
      p_partida_id: partidaId,
      p_tipo: tipo,
      p_time_beneficiado: time_beneficiado,
      p_autor_inscricao_id: autor_inscricao_id ?? null,
      p_assistencia_inscricao_id: assistencia_inscricao_id ?? null,
      p_segundo_partida: segundos,
      p_criado_por: auth.dados.usuario.id,
      p_idempotency_key: chaveIdempotencia,
    },
  );

  if (erroRpc || !rpcData) {
    return jsonErro("Não foi possível registrar o gol.", 500, "falha_banco");
  }

  const res = rpcData as {
    ok: boolean;
    erro?: string;
    codigo?: string;
    duplicado?: boolean;
    evento?: { id: string; [key: string]: unknown };
    gols_casa?: number;
    gols_visitante?: number;
    atingiu_limite_gols?: boolean;
  };

  if (!res.ok || !res.evento) {
    if (res.erro === "ja_encerrada") {
      return jsonErro("A partida já está encerrada.", 409, "ja_encerrada");
    }
    if (res.erro === "partida_nao_encontrada") {
      return jsonErro("partida_nao_encontrada", 404);
    }
    if (res.erro === "time_invalido") {
      return jsonErro("Time não está nesta partida.", 400, "time_invalido");
    }
    return jsonErro("Não foi possível registrar o gol.", 500, "falha_banco");
  }

  const evento = res.evento;
  const novosGolsCasa = Number(res.gols_casa ?? partida.gols_casa);
  const novosGolsVis = Number(res.gols_visitante ?? partida.gols_visitante);
  const limiteGols = partida.limite_gols ? Number(partida.limite_gols) : null;
  const atingiuLimiteGols = Boolean(res.atingiu_limite_gols);

  let decisaoEncerramento: ReturnType<typeof decidirProximaPartida> | null =
    null;

  if (atingiuLimiteGols) {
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
    decisaoEncerramento = decidirProximaPartida({
      timeCasa: partida.time_casa as TimeLetra,
      timeVisitante: partida.time_visitante as TimeLetra,
      golsCasa: novosGolsCasa,
      golsVisitante: novosGolsVis,
      timeDefensor: (partida.time_defensor as TimeLetra | null) ?? null,
      regraEmpate: cfg.regra_empate,
      quantidadeTimes,
    });
  }

  if (!res.duplicado) {
    after(async () => {
      await registrarLog({
        grupoId: jogo.grupo_id,
        usuarioId: auth.dados.usuario.id,
        acao: atingiuLimiteGols
          ? "partida_encerrada_limite_gols"
          : "partida_gol_registrado",
        entidade: "partida_eventos",
        entidadeId: evento.id,
        depois: {
          partida_id: partidaId,
          tipo,
          time_beneficiado,
          placar: `${novosGolsCasa}x${novosGolsVis}`,
          ...(decisaoEncerramento
            ? {
                vencedor: decisaoEncerramento.vencedor,
                quem_sai: decisaoEncerramento.quemSai,
                limite_gols: limiteGols,
              }
            : {}),
        },
      });
    });
  }

  return jsonOk(
    {
      ok: true,
      duplicado: Boolean(res.duplicado),
      evento,
      gols_casa: novosGolsCasa,
      gols_visitante: novosGolsVis,
      atingiuLimiteGols,
      encerradaPorLimiteGols: atingiuLimiteGols,
      decisao: decisaoEncerramento,
    },
    res.duplicado ? 200 : 201,
  );
  } catch (err) {
    return jsonErro("erro_interno", 500, "erro_interno", err);
  }
}
