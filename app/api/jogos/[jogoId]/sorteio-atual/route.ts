import { connection } from "next/server";
import { extrairNomesTimesJogo } from "@/src/domain/coletes";
import { calcularRodadaAtual } from "@/src/domain/cronograma";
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
  _request: Request,
  context: { params: Promise<{ jogoId: string }> },
) {
  await connection();
  const { jogoId } = await context.params;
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
  const sorteioAutomaticoLiberado =
    auth.dados.usuario.is_superadmin ||
    agora.getTime() >= rodadaJogo.dataHoraSorteio.getTime();
  const horarioSorteioAutomatico = rodadaJogo.horaSorteioConfigurada;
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

  let query = db
    .from("sorteios")
    .select("id, status")
    .eq("jogo_id", jogoId)
    .order("versao", { ascending: false })
    .limit(1);

  if (!podeGestao) {
    query = query.in("status", ["confirmado", "desatualizado"]);
  }

  const { data: ultimo } = await query.maybeSingle();

  if (!podeGestao) {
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

  const [titulares, suplentesConvidados, avaliacao, qtdAutoRes] = await Promise.all([
    obterTitularesParaSorteio(jogoId),
    obterSuplentesConvidadosParaSorteio(jogoId),
    ultimo ? avaliarSorteioCompleto(ultimo.id) : Promise.resolve(null),
    db
      .from("sorteios")
      .select("id", { count: "exact", head: true })
      .eq("jogo_id", jogoId)
      .eq("tipo", "automatico"),
  ]);

  const cota = calcularCotaSorteiosAutomaticos(
    qtdAutoRes.count ?? 0,
    Boolean(jogo.sorteios_auto_extras_liberados),
  );

  return jsonOk({
    jogo: jogoPayload,
    nomesTimes,
    limites,
    sorteioAutomaticoLiberado,
    horarioSorteioAutomatico,
    dataHoraSorteioAutomatico,
    qtdAutomaticos: cota.qtdAutomaticos,
    sorteiosAutoExtrasLiberados: cota.extrasLiberados,
    limiteAutomaticos: cota.limiteAtual,
    permissoes: { podeGestao, podeLiberarIncompleto },
    titulares: avaliacao?.titulares ?? titulares,
    suplentesConvidados,
    sorteio: avaliacao?.sorteio ?? null,
    alocacoes: avaliacao?.alocacoes ?? [],
    validacaoDura: avaliacao?.validacaoDura ?? null,
    penalidades: avaliacao?.penalidades ?? null,
    repeticao: avaliacao?.repeticao ?? null,
  });
}
