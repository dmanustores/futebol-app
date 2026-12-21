import { after, connection } from "next/server";
import { calcularRodadaAtual } from "@/src/domain/cronograma";
import {
  extrairCoresColetes,
  extrairNomesTimesJogo,
} from "@/src/domain/coletes";
import {
  normalizarPlanoGrupo,
  planoPermiteGolPorVoz,
  RESUMO_PARTIDAS_WHATSAPP,
  sortearVarianteSemRepetir,
  tomDoPlano,
} from "@/src/domain/mensagens-catalogo";
import {
  calcularClassificacaoDia,
  calcularRankingJogadores,
  decidirProximaPartida,
  extrairConfigPartidas,
  gerarTextoResumoPartidas,
  sugerirConfrontoInicial,
  type TimeLetra,
} from "@/src/domain/partidas";
import { iniciarPartidaSchema } from "@/src/schemas/partidas";
import { getDb } from "@/src/server/db";
import {
  construirContextoPermissaoGrupo,
  exigirSessao,
  jsonErro,
  jsonOk,
  obterMembroDoGrupo,
  obterPermissoesDoGrupo,
  verificarPermissaoAcaoMembro,
  verificarPermissaoMembro,
} from "@/src/server/guards";
import {
  temPermissaoGestao,
  temVisibilidadeJogador,
} from "@/src/domain/permissoes";
import { registrarLog } from "@/src/server/logs";
import { encerrarPartidasExpiradasDoJogo } from "@/src/server/partidas";
import { executarTickGrupo } from "@/src/server/tick";
import {
  caminhoDestinoAviso,
  gerarLinkWhatsapp,
  obterBaseUrlRequisicao,
} from "@/src/server/notificacoes";

export async function GET(
  request: Request,
  context: { params: Promise<{ jogoId: string }> },
) {
  try {
    await connection();
  let { jogoId } = await context.params;
  const grupoIdParam = new URL(request.url).searchParams.get("grupoId");
  const db = getDb();

  let sessaoRes: Awaited<ReturnType<typeof exigirSessao>>;
  if (jogoId === "atual" && grupoIdParam) {
    const [tick, sessao] = await Promise.all([
      executarTickGrupo(grupoIdParam),
      exigirSessao(),
    ]);
    sessaoRes = sessao;
    if (!sessaoRes.ok) return sessaoRes.resposta;
    if (!tick.jogoId) return jsonErro("jogo_nao_encontrado", 404);
    jogoId = tick.jogoId;
  } else {
    sessaoRes = await exigirSessao();
    if (!sessaoRes.ok) return sessaoRes.resposta;
  }

  const { data: jogo, error } = await db
    .from("jogos")
    .select(
      "id, grupo_id, data_hora, status, nomes_times, partidas_encerradas_em, fim_prorrogado_em, grupos!inner(nome, fuso, config)",
    )
    .eq("id", jogoId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  const [membro, permissoesGrupo, sorteioRes, partidasInitRes] = await Promise.all([
    obterMembroDoGrupo(jogo.grupo_id, sessaoRes.dados.id),
    obterPermissoesDoGrupo(jogo.grupo_id),
    db
      .from("sorteios")
      .select("id, status")
      .eq("jogo_id", jogoId)
      .in("status", ["confirmado", "desatualizado"])
      .order("versao", { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from("partidas")
      .select("*")
      .eq("jogo_id", jogoId)
      .order("numero", { ascending: true }),
  ]);

  const auth = verificarPermissaoMembro(sessaoRes.dados, membro, "membro");
  if (!auth.ok) return auth.resposta;

  const ctxPerm = construirContextoPermissaoGrupo(
    auth.dados.usuario,
    auth.dados.membro,
    permissoesGrupo,
  );
  if (!temVisibilidadeJogador(ctxPerm, "jog.partidas")) {
    return jsonErro("Recurso desabilitado nas configurações do grupo.", 403, "oculto_grupo");
  }

  const grupo = Array.isArray(jogo.grupos) ? jogo.grupos[0] : jogo.grupos;
  const configObj =
    grupo?.config &&
    typeof grupo.config === "object" &&
    !Array.isArray(grupo.config)
      ? (grupo.config as Record<string, unknown>)
      : null;
  const planoGrupo = normalizarPlanoGrupo(configObj?.plano);
  const configPartidas = extrairConfigPartidas(grupo?.config);
  const coletesCores = extrairCoresColetes(grupo?.config);
  const nomesTimes = extrairNomesTimesJogo(jogo.nomes_times);

  const podeControlar = temPermissaoGestao(ctxPerm, "part.operar");
  const podeReabrirDia = podeControlar;
  const podeUsarVoz = podeControlar && planoPermiteGolPorVoz(planoGrupo);

  const sorteio = sorteioRes.data;
  let partidas = partidasInitRes.data ?? [];

  // Encerra automaticamente apenas se houver partida em_andamento com tempo limite já atingido
  const autoEncerramento = await encerrarPartidasExpiradasDoJogo(
    jogoId,
    jogo.grupo_id,
    grupo?.config,
    new Date(),
    { partidasPreCarregadas: partidas, nomesTimes },
  );

  if (autoEncerramento.encerradas > 0 || autoEncerramento.pausadasNoLimite > 0) {
    const { data: partidasAtualizadas } = await db
      .from("partidas")
      .select("*")
      .eq("jogo_id", jogoId)
      .order("numero", { ascending: true });
    partidas = partidasAtualizadas ?? partidas;
  }

  const partidaIds = partidas.map((p) => p.id as string);

  const [alocsRes, eventosRes] = await Promise.all([
    sorteio
      ? db
          .from("sorteio_alocacoes")
          .select(
            "inscricao_id, time, papel, inscricoes!inner(eh_convidado, convidado_nome, membro:membros!inscricoes_membro_id_fkey(apelido))",
          )
          .eq("sorteio_id", sorteio.id)
      : Promise.resolve({ data: null }),
    partidaIds.length > 0
      ? db
          .from("partida_eventos")
          .select("*")
          .in("partida_id", partidaIds)
          .order("criado_em", { ascending: true })
      : Promise.resolve({ data: [] }),
  ]);

  let jogadoresTimes: Array<{
    inscricaoId: string;
    apelido: string;
    time: TimeLetra;
    papel: "goleiro" | "linha";
  }> = [];

  if (alocsRes.data) {
    jogadoresTimes = alocsRes.data.map((a) => {
      const insc = Array.isArray(a.inscricoes) ? a.inscricoes[0] : a.inscricoes;
      const m = insc?.membro
        ? Array.isArray(insc.membro)
          ? insc.membro[0]
          : insc.membro
        : null;
      return {
        inscricaoId: a.inscricao_id as string,
        apelido: insc?.eh_convidado
          ? ((insc.convidado_nome as string | null) ?? "Convidado")
          : ((m?.apelido as string | null) ?? "Jogador"),
        time: a.time as TimeLetra,
        papel: a.papel as "goleiro" | "linha",
      };
    });
  }

  const eventosRows = eventosRes.data;

  const mapaJog = new Map(jogadoresTimes.map((j) => [j.inscricaoId, j]));
  const eventos = (eventosRows ?? []).map((e) => ({
    id: e.id as string,
    partida_id: e.partida_id as string,
    tipo: e.tipo as "gol" | "gol_contra",
    time_beneficiado: e.time_beneficiado as TimeLetra,
    autor_inscricao_id: (e.autor_inscricao_id as string | null) ?? null,
    autor_apelido: e.autor_inscricao_id
      ? (mapaJog.get(e.autor_inscricao_id)?.apelido ?? "Jogador")
      : null,
    assistencia_inscricao_id:
      (e.assistencia_inscricao_id as string | null) ?? null,
    assistencia_apelido: e.assistencia_inscricao_id
      ? (mapaJog.get(e.assistencia_inscricao_id)?.apelido ?? "Jogador")
      : null,
    segundo_partida: Number(e.segundo_partida) || 0,
    criado_em: e.criado_em as string,
  }));

  const encerradas = partidas.filter((p) => p.status === "encerrada");
  const partidaAtiva =
    partidas.find((p) => p.status !== "encerrada") ?? null;

  const quantidadeTimes =
    configObj &&
    typeof configObj.quantidade_times === "number" &&
    Number.isInteger(configObj.quantidade_times) &&
    configObj.quantidade_times >= 2 &&
    configObj.quantidade_times <= 4
      ? configObj.quantidade_times
      : 3;

  // Sugestão para próxima partida
  const inicial = sugerirConfrontoInicial(
    configPartidas.ordem_inicio_partidas,
    jogoId,
    quantidadeTimes,
  );
  let sugestaoProxima: {
    time_casa: TimeLetra;
    time_visitante: TimeLetra;
    time_defensor: TimeLetra | null;
  } = {
    time_casa: inicial.time_casa,
    time_visitante: inicial.time_visitante,
    time_defensor: null,
  };

  if (encerradas.length > 0) {
    const ultima = encerradas[encerradas.length - 1];
    const penultima =
      encerradas.length > 1 ? encerradas[encerradas.length - 2] : null;
    const dec = decidirProximaPartida({
      timeCasa: ultima.time_casa as TimeLetra,
      timeVisitante: ultima.time_visitante as TimeLetra,
      golsCasa: Number(ultima.gols_casa),
      golsVisitante: Number(ultima.gols_visitante),
      timeDefensor: (ultima.time_defensor as TimeLetra | null) ?? null,
      regraEmpate: configPartidas.regra_empate,
      quemSaiManual:
        configPartidas.regra_empate === "manual"
          ? ((ultima.proximo_fora as TimeLetra | null) ?? null)
          : null,
      quantidadeTimes,
      ultimoQueSaiu: (penultima?.proximo_fora as TimeLetra | null) ?? null,
    });
    sugestaoProxima = {
      time_casa: dec.proximoCasa,
      time_visitante: dec.proximoVisitante,
      time_defensor: dec.proximoDefensor,
    };
  }

  const classificacao = calcularClassificacaoDia(
    encerradas.map((p) => ({
      time_casa: p.time_casa as TimeLetra,
      time_visitante: p.time_visitante as TimeLetra,
      gols_casa: Number(p.gols_casa),
      gols_visitante: Number(p.gols_visitante),
      vencedor: (p.vencedor as TimeLetra | "empate" | null) ?? null,
    })),
    quantidadeTimes,
  );

  const ranking = calcularRankingJogadores(eventos, jogadoresTimes);
  const fraseAnimacao = sortearVarianteSemRepetir(
    RESUMO_PARTIDAS_WHATSAPP[tomDoPlano(planoGrupo)],
  );
  const textoResumo = gerarTextoResumoPartidas({
    grupoNome: grupo?.nome ?? "Futebol",
    classificacao,
    ranking,
    totalPartidas: encerradas.length,
    nomesTimes,
    fraseAnimacao,
  });

  const baseUrl = obterBaseUrlRequisicao(request);
  const urlPartidas = baseUrl
    ? `${baseUrl}${caminhoDestinoAviso("partidas_resumo", jogo.grupo_id)}`
    : undefined;

  const fuso = grupo?.fuso || "America/Sao_Paulo";
  const rodada = calcularRodadaAtual(
    new Date(jogo.data_hora as string),
    grupo?.config,
    fuso,
  );
  const fimPrevistoIso =
    (jogo.fim_prorrogado_em as string | null) ??
    rodada.dataHoraFimJogo.toISOString();

  return jsonOk({
    jogoId: jogo.id,
    grupo: {
      nome: grupo?.nome ?? "",
      fuso,
      plano: planoGrupo,
    },
    configPartidas,
    fimJogoPrevistoIso: fimPrevistoIso,
    fimProrrogado: Boolean(jogo.fim_prorrogado_em),
    horaFimJogoConfigurada: rodada.horaFimJogoConfigurada,
    quantidadeTimes,
    coletesCores,
    nomesTimes,
    partidasDiaEncerradas: Boolean(jogo.partidas_encerradas_em),
    partidasEncerradasEm: jogo.partidas_encerradas_em ?? null,
    permissoes: { podeControlar, podeReabrirDia, podeUsarVoz },
    temTimesConfirmados: Boolean(sorteio),
    jogadoresTimes,
    partidaAtiva,
    partidas,
    eventos,
    sugestaoProxima,
    classificacao,
    ranking,
    encerradaAutomaticamente: autoEncerramento.ultimaEncerrada,
    whatsappResumoUrl: gerarLinkWhatsapp(textoResumo, urlPartidas),
  });
  } catch (err) {
    return jsonErro("erro_interno", 500, "erro_interno", err);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ jogoId: string }> },
) {
  try {
    const { jogoId } = await context.params;
  const db = getDb();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = iniciarPartidaSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  const [jogoRes, sessaoRes] = await Promise.all([
    db
      .from("jogos")
      .select("id, grupo_id, nomes_times, partidas_encerradas_em, grupos!inner(config)")
      .eq("id", jogoId)
      .maybeSingle(),
    exigirSessao(),
  ]);

  if (!sessaoRes.ok) return sessaoRes.resposta;
  const { data: jogo, error } = jogoRes;
  if (error) return jsonErro("falha_banco", 500);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  if (jogo.partidas_encerradas_em) {
    return jsonErro(
      "As partidas do dia foram encerradas. Apenas um ADM pode reabrir.",
      409,
      "partidas_dia_encerradas",
    );
  }

  const grupoParaValidacao = Array.isArray(jogo.grupos)
    ? jogo.grupos[0]
    : jogo.grupos;
  const coresAtivasGrupo = extrairCoresColetes(
    grupoParaValidacao?.config,
  ).filter((c) => c.ativo);
  const nomesTimesAtuais = extrairNomesTimesJogo(jogo.nomes_times);
  if (
    coresAtivasGrupo.length >= 3 &&
    (["A", "B", "C"] as const).some((l) => !nomesTimesAtuais[l]?.nome)
  ) {
    return jsonErro(
      "Escolha a cor dos coletes dos times antes de iniciar a partida.",
      400,
      "cores_times_pendentes",
    );
  }

  const [membro, permissoesGrupo, sorteioRes, partidasExistentesRes] = await Promise.all([
    obterMembroDoGrupo(jogo.grupo_id, sessaoRes.dados.id),
    obterPermissoesDoGrupo(jogo.grupo_id),
    db
      .from("sorteios")
      .select("id, status")
      .eq("jogo_id", jogoId)
      .in("status", ["confirmado", "desatualizado"])
      .order("versao", { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from("partidas")
      .select("*")
      .eq("jogo_id", jogoId)
      .order("numero", { ascending: false }),
  ]);

  const auth = verificarPermissaoAcaoMembro(
    sessaoRes.dados,
    membro,
    permissoesGrupo,
    "part.operar",
  );
  if (!auth.ok) return auth.resposta;

  if (!sorteioRes.data) {
    return jsonErro(
      "Confirme o sorteio dos times em Gestão → Sorteio antes de iniciar as partidas.",
      409,
      "sorteio_nao_confirmado",
    );
  }

  const grupo = Array.isArray(jogo.grupos) ? jogo.grupos[0] : jogo.grupos;
  const partidasExistentes = partidasExistentesRes.data ?? [];

  // Encerra automaticamente apenas se houver partida anterior expirada
  const autoEnc = await encerrarPartidasExpiradasDoJogo(
    jogoId,
    jogo.grupo_id,
    grupo?.config,
    new Date(),
    {
      partidasPreCarregadas: partidasExistentes,
      nomesTimes: extrairNomesTimesJogo(jogo.nomes_times),
    },
  );

  const aindaAtiva =
    autoEnc.encerradas > 0 || autoEnc.pausadasNoLimite > 0
      ? (
          await db
            .from("partidas")
            .select("id")
            .eq("jogo_id", jogoId)
            .in("status", ["em_andamento", "pausada"])
            .limit(1)
            .maybeSingle()
        ).data
      : partidasExistentes.find(
          (p) => p.status === "em_andamento" || p.status === "pausada",
        );

  if (aindaAtiva) {
    return jsonErro(
      "Encerre a partida atual antes de iniciar outra.",
      409,
      "partida_ja_ativa",
    );
  }

  const numero = ((partidasExistentes[0]?.numero as number | undefined) ?? 0) + 1;
  const cfg = extrairConfigPartidas(grupo?.config);
  const agora = new Date().toISOString();

  const { data: partida, error: erroInsert } = await db
    .from("partidas")
    .insert({
      jogo_id: jogoId,
      numero,
      time_casa: parsed.data.time_casa,
      time_visitante: parsed.data.time_visitante,
      time_defensor: parsed.data.time_defensor ?? null,
      status: "em_andamento",
      duracao_segundos: cfg.tempo_partida_minutos * 60,
      limite_gols: cfg.limite_gols,
      segundos_acumulados: 0,
      iniciada_em: agora,
      retomada_em: agora,
      criado_por: auth.dados.usuario.id,
    })
    .select("*")
    .single();

  if (erroInsert || !partida) {
    return jsonErro("Não foi possível iniciar a partida.", 500, "falha_banco");
  }

  after(async () => {
    await registrarLog({
      grupoId: jogo.grupo_id,
      usuarioId: auth.dados.usuario.id,
      acao: "partida_iniciada",
      entidade: "partidas",
      entidadeId: partida.id,
      depois: {
        numero,
        confronto: `${parsed.data.time_casa} x ${parsed.data.time_visitante}`,
      },
    });
  });

  return jsonOk({ ok: true, partida }, 201);
  } catch (err) {
    return jsonErro("erro_interno", 500, "erro_interno", err);
  }
}
