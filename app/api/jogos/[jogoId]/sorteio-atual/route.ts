import { connection } from "next/server";
import { extrairNomesTimesJogo } from "@/src/domain/coletes";
import {
  calcularRodadaAtual,
  podeIniciarSorteioAutomatico,
} from "@/src/domain/cronograma";
import { calcularCotaSorteiosAutomaticos } from "@/src/domain/sorteio/tipos";
import { calcularLimitesListaGrupo } from "@/src/schemas/grupos";
import { getDb } from "@/src/server/db";
import {
  exigirSessao,
  jsonErro,
  jsonOk,
  obterMembroDoGrupo,
  verificarPermissaoMembro,
} from "@/src/server/guards";
import {
  avaliarSorteioCompleto,
  contarSuplentesElegiveisParaSorteio,
  obterSuplentesConvidadosParaSorteio,
  obterTitularesParaSorteio,
} from "@/src/server/sorteio";
import { executarTickGrupo } from "@/src/server/tick";

/**
 * GET /api/jogos/[jogoId]/sorteio-atual
 * Retorna o sorteio mais recente do jogo.
 * - Jogador comum recebe apenas sorteio confirmado/desatualizado, SEM estrelas.
 * - Fiscal/ADM/Superadmin recebe o último rascunho/confirmado + titulares com estrelas.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ jogoId: string }> },
) {
  await connection();
  const { jogoId } = await context.params;
  const sorteioIdParam = new URL(request.url).searchParams.get("sorteioId");
  const db = getDb();

  const [jogoRes, sessaoRes] = await Promise.all([
    db
      .from("jogos")
      .select("id, grupo_id, data_hora, status, nomes_times, sorteios_auto_extras_liberados, grupos!inner(fuso, config)")
      .eq("id", jogoId)
      .maybeSingle(),
    exigirSessao(),
  ]);

  if (!sessaoRes.ok) return sessaoRes.resposta;
  const { data: jogo, error } = jogoRes;
  if (error) return jsonErro("falha_banco", 500);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  const [membro] = await Promise.all([
    obterMembroDoGrupo(jogo.grupo_id, sessaoRes.dados.id),
    executarTickGrupo(jogo.grupo_id),
  ]);

  const auth = verificarPermissaoMembro(sessaoRes.dados, membro, "membro");
  if (!auth.ok) return auth.resposta;

  const grupo = Array.isArray(jogo.grupos) ? jogo.grupos[0] : jogo.grupos;
  const fuso = (grupo as { fuso?: string } | null)?.fuso || "America/Sao_Paulo";
  const limites = calcularLimitesListaGrupo(grupo?.config);
  const rodadaJogo = calcularRodadaAtual(
    new Date(jogo.data_hora),
    grupo?.config,
    fuso,
  );
  const agora = new Date();
  const horarioSorteioAutomatico = rodadaJogo.horaSorteioConfigurada;
  const horarioPrazoPagamento = rodadaJogo.horaPrazoPagamentoConfigurada;
  const dataHoraSorteioAutomatico = rodadaJogo.dataHoraSorteio.toISOString();
  const jogoPayload = {
    id: jogo.id,
    grupo_id: jogo.grupo_id,
    data_hora: jogo.data_hora,
    status: jogo.status,
    nomes_times: jogo.nomes_times,
  };
  const nomesTimes = extrairNomesTimesJogo(jogo.nomes_times);

  const podeGestao =
    auth.dados.usuario.is_superadmin ||
    Boolean(auth.dados.membro?.papel_adm) ||
    Boolean(auth.dados.membro?.papel_fiscal);

  const podeLiberarIncompleto =
    auth.dados.usuario.is_superadmin || Boolean(auth.dados.membro?.papel_adm);

  if (!podeGestao) {
    const { data: ultimo } = await db
      .from("sorteios")
      .select("id, status")
      .eq("jogo_id", jogoId)
      .in("status", ["confirmado", "desatualizado"])
      .order("versao", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!ultimo) {
      return jsonOk({ jogo: jogoPayload, nomesTimes, limites, sorteio: null, alocacoes: [] });
    }
    const av = await avaliarSorteioCompleto(ultimo.id);
    if (!av) return jsonOk({ jogo: jogoPayload, nomesTimes, limites, sorteio: null, alocacoes: [] });
    return jsonOk({
      jogo: jogoPayload,
      nomesTimes,
      limites,
      sorteio: av.sorteio,
      alocacoes: av.alocacoes.map((a) => ({
        inscricaoId: a.inscricaoId,
        membroId: a.membroId,
        apelido: a.apelido,
        time: a.time,
        papel: a.papel,
      })),
    });
  }

  const { data: todosSorteios } = await db
    .from("sorteios")
    .select(
      "id, versao, tipo, status, manual_finalizado, indice_repeticao, penalidade_total, criado_em, confirmado_em",
    )
    .eq("jogo_id", jogoId)
    .order("versao", { ascending: true });

  const listaSorteios = todosSorteios ?? [];
  const listaSorteiosVisiveis = listaSorteios.filter(
    (s) =>
      s.tipo === "automatico" ||
      s.status === "confirmado" ||
      s.status === "desatualizado" ||
      (Boolean(s.manual_finalizado) && s.status !== "substituido"),
  );
  const sorteioAlvo =
    (sorteioIdParam
      ? listaSorteios.find((s) => s.id === sorteioIdParam)
      : undefined) ??
    listaSorteiosVisiveis[listaSorteiosVisiveis.length - 1] ??
    null;

  const [titulares, suplentesConvidados, avaliacao, suplentesElegiveis] =
    await Promise.all([
      obterTitularesParaSorteio(jogoId),
      obterSuplentesConvidadosParaSorteio(jogoId),
      sorteioAlvo ? avaliarSorteioCompleto(sorteioAlvo.id) : Promise.resolve(null),
      contarSuplentesElegiveisParaSorteio(jogoId),
    ]);

  const titularesLista = avaliacao?.titulares ?? titulares;
  const titularesIrregulares = titularesLista.filter(
    (t) => t.status_pagamento !== "pago" && t.status_pagamento !== "local",
  ).length;
  const estadoHorario = podeIniciarSorteioAutomatico({
    agora,
    dataHoraPrazoPagamento: rodadaJogo.dataHoraPrazoPagamento,
    dataHoraSorteio: rodadaJogo.dataHoraSorteio,
    titularesAtivos: titularesLista.length,
    vagasTitulares: limites.vagasTitulares,
    titularesIrregulares,
    suplentesElegiveis,
  });
  const sorteioAutomaticoLiberado =
    auth.dados.usuario.is_superadmin || estadoHorario.liberado;

  const qtdAutomaticos = listaSorteios.filter(
    (s) => s.tipo === "automatico",
  ).length;

  const cota = calcularCotaSorteiosAutomaticos(
    qtdAutomaticos,
    Boolean(jogo.sorteios_auto_extras_liberados),
  );

  return jsonOk({
    jogo: jogoPayload,
    nomesTimes,
    limites,
    sorteioAutomaticoLiberado,
    sorteioAntecipadoLiberado: estadoHorario.antecipado,
    motivoBloqueioHorario: auth.dados.usuario.is_superadmin
      ? null
      : (estadoHorario.motivoBloqueio ?? null),
    horarioPrazoPagamento,
    horarioSorteioAutomatico,
    dataHoraSorteioAutomatico,
    qtdAutomaticos: cota.qtdAutomaticos,
    sorteiosAutoExtrasLiberados: cota.extrasLiberados,
    limiteAutomaticos: cota.limiteAtual,
    permissoes: { podeGestao, podeLiberarIncompleto },
    titulares: titularesLista,
    suplentesConvidados,
    sorteios: listaSorteiosVisiveis,
    sorteio: avaliacao?.sorteio ?? null,
    alocacoes: avaliacao?.alocacoes ?? [],
    validacaoDura: avaliacao?.validacaoDura ?? null,
    penalidades: avaliacao?.penalidades ?? null,
    repeticao: avaliacao?.repeticao ?? null,
  });
}
