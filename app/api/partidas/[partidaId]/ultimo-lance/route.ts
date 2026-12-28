import { after } from "next/server";
import {
  decidirProximaPartida,
  extrairConfigPartidas,
  partidaEncerrouPorLimiteGols,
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

/**
 * POST /api/partidas/[partidaId]/ultimo-lance
 * Permite computar um gol no estouro do cronômetro na partida recém-encerrada,
 * desde que a próxima partida ainda não tenha sido iniciada e o dia não esteja encerrado.
 */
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
        .select(
          "*, jogos!inner(id, grupo_id, status, partidas_encerradas_em, grupos!inner(config))",
        )
        .eq("id", partidaId)
        .maybeSingle(),
      exigirSessao(),
    ]);

    if (!sessaoRes.ok) return sessaoRes.resposta;
    const { data: partida, error } = partidaRes;

    if (error) return jsonErro("falha_banco", 500);
    if (!partida) return jsonErro("partida_nao_encontrada", 404);

    if (partida.status !== "encerrada") {
      return jsonErro(
        "Esta partida ainda está em andamento. Registre o gol normalmente.",
        409,
        "partida_nao_encerrada",
      );
    }

    if (
      partidaEncerrouPorLimiteGols({
        limite_gols:
          partida.limite_gols !== null && partida.limite_gols !== undefined
            ? Number(partida.limite_gols)
            : null,
        gols_casa: Number(partida.gols_casa),
        gols_visitante: Number(partida.gols_visitante),
      })
    ) {
      return jsonErro(
        "Partida encerrada por limite de gols não permite gol no último lance.",
        409,
        "encerrada_por_limite_gols",
      );
    }

    const jogo = Array.isArray(partida.jogos)
      ? partida.jogos[0]
      : partida.jogos;
    const grupo = Array.isArray(jogo.grupos) ? jogo.grupos[0] : jogo.grupos;

    if (jogo.status === "encerrado" || jogo.partidas_encerradas_em) {
      return jsonErro(
        "As partidas do dia já foram encerradas.",
        409,
        "dia_encerrado",
      );
    }

    const [membro, permissoesGrupo, posterioresRes] = await Promise.all([
      obterMembroDoGrupo(jogo.grupo_id, sessaoRes.dados.id),
      obterPermissoesDoGrupo(jogo.grupo_id),
      db
        .from("partidas")
        .select("id")
        .eq("jogo_id", jogo.id)
        .gt("numero", partida.numero)
        .limit(1),
    ]);

    const auth = verificarPermissaoAcaoMembro(
      sessaoRes.dados,
      membro,
      permissoesGrupo,
      "part.operar",
    );
    if (!auth.ok) return auth.resposta;

    if (posterioresRes.error) return jsonErro("falha_banco", 500);
    if ((posterioresRes.data ?? []).length > 0) {
      return jsonErro(
        "Só é possível lançar gol no último lance antes de iniciar a próxima partida.",
        409,
        "proxima_ja_iniciada",
      );
    }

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
      idempotency_key,
    } = parsed.data;

    if (
      time_beneficiado !== partida.time_casa &&
      time_beneficiado !== partida.time_visitante
    ) {
      return jsonErro("Time não está nesta partida.", 400, "time_invalido");
    }

    const chaveIdempotencia =
      idempotency_key ??
      request.headers.get("x-idempotency-key")?.trim() ??
      null;

    if (chaveIdempotencia) {
      const { data: existente } = await db
        .from("partida_eventos")
        .select("*")
        .eq("partida_id", partidaId)
        .eq("idempotency_key", chaveIdempotencia)
        .maybeSingle();

      if (existente) {
        return jsonOk({
          ok: true,
          duplicado: true,
          evento: existente,
          gols_casa: Number(partida.gols_casa),
          gols_visitante: Number(partida.gols_visitante),
          vencedor: partida.vencedor,
        });
      }
    }

    const segundoPartida = Number(partida.duracao_segundos) || 0;
    const { data: evento, error: erroEvento } = await db
      .from("partida_eventos")
      .insert({
        partida_id: partidaId,
        tipo,
        time_beneficiado,
        autor_inscricao_id: autor_inscricao_id ?? null,
        assistencia_inscricao_id: assistencia_inscricao_id ?? null,
        segundo_partida: segundoPartida,
        criado_por: auth.dados.usuario.id,
        idempotency_key: chaveIdempotencia,
      })
      .select("*")
      .single();

    if (erroEvento || !evento) {
      return jsonErro("Não foi possível registrar o gol.", 500, "falha_banco");
    }

    const novosGolsCasa =
      Number(partida.gols_casa) +
      (time_beneficiado === partida.time_casa ? 1 : 0);
    const novosGolsVis =
      Number(partida.gols_visitante) +
      (time_beneficiado === partida.time_visitante ? 1 : 0);

    const novoVencedor: TimeLetra | "empate" =
      novosGolsCasa > novosGolsVis
        ? (partida.time_casa as TimeLetra)
        : novosGolsVis > novosGolsCasa
          ? (partida.time_visitante as TimeLetra)
          : "empate";

    const cfg = extrairConfigPartidas(grupo?.config);
    const cfgObj =
      grupo?.config &&
      typeof grupo.config === "object" &&
      !Array.isArray(grupo.config)
        ? (grupo.config as Record<string, unknown>)
        : {};
    const quantidadeTimes =
      typeof cfgObj.quantidade_times === "number" &&
      Number.isInteger(cfgObj.quantidade_times) &&
      cfgObj.quantidade_times >= 2 &&
      cfgObj.quantidade_times <= 4
        ? cfgObj.quantidade_times
        : 3;

    const decisao = decidirProximaPartida({
      timeCasa: partida.time_casa as TimeLetra,
      timeVisitante: partida.time_visitante as TimeLetra,
      golsCasa: novosGolsCasa,
      golsVisitante: novosGolsVis,
      timeDefensor: (partida.time_defensor as TimeLetra | null) ?? null,
      regraEmpate: cfg.regra_empate,
      quantidadeTimes,
    });

    const { error: erroPartida } = await db
      .from("partidas")
      .update({
        gols_casa: novosGolsCasa,
        gols_visitante: novosGolsVis,
        vencedor: novoVencedor,
        proximo_fora: decisao.quemSai,
      })
      .eq("id", partidaId);

    if (erroPartida) {
      // Compensa removendo o evento se falhar a atualização do placar
      await db.from("partida_eventos").delete().eq("id", evento.id);
      return jsonErro(
        "Não foi possível atualizar o placar da partida.",
        500,
        "falha_banco",
      );
    }

    after(async () => {
      await registrarLog({
        grupoId: jogo.grupo_id,
        usuarioId: auth.dados.usuario.id,
        acao: "partida_gol_ultimo_lance",
        entidade: "partida_eventos",
        entidadeId: evento.id,
        antes: {
          placar: `${partida.gols_casa}x${partida.gols_visitante}`,
          vencedor: partida.vencedor,
        },
        depois: {
          partida_id: partidaId,
          numero: partida.numero,
          tipo,
          time_beneficiado,
          placar: `${novosGolsCasa}x${novosGolsVis}`,
          vencedor: novoVencedor,
          quem_sai: decisao.quemSai,
        },
      });
    });

    return jsonOk(
      {
        ok: true,
        duplicado: false,
        evento,
        gols_casa: novosGolsCasa,
        gols_visitante: novosGolsVis,
        vencedor: novoVencedor,
        decisao,
      },
      201,
    );
  } catch (err) {
    return jsonErro("erro_interno", 500, "erro_interno", err);
  }
}
