import "server-only";
import { calcularPenalidades } from "@/src/domain/sorteio/penalidades";
import {
  avaliarAlertaRepeticao,
  calcularIndiceRepeticao,
  type ParReferencia,
} from "@/src/domain/sorteio/repeticao";
import {
  extrairConfigSorteio,
  type AlocacaoSorteio,
  type JogadorSorteio,
  type TimeLetra,
} from "@/src/domain/sorteio/tipos";
import { validarRegrasDuras } from "@/src/domain/sorteio/validar";
import { getDb } from "@/src/server/db";
import { registrarLog } from "@/src/server/logs";
import {
  criarAvisoENotificar,
  obterFiscaisEAdmsDoGrupo,
} from "@/src/server/notificacoes";

/**
 * Busca os 2 últimos sorteios confirmados de jogos anteriores do mesmo grupo
 * para calcular o índice de repetição (semana anterior e retrasada).
 */
export async function obterReferenciasRepeticao(
  grupoId: string,
  jogoAtualId: string,
): Promise<{ anterior: ParReferencia[]; retrasada: ParReferencia[] }> {
  const db = getDb();

  const { data: sorteiosAnteriores } = await db
    .from("sorteios")
    .select("id, jogo_id, jogos!inner(grupo_id, data_hora)")
    .eq("jogos.grupo_id", grupoId)
    .neq("jogo_id", jogoAtualId)
    .eq("status", "confirmado")
    .order("confirmado_em", { ascending: false })
    .limit(2);

  if (!sorteiosAnteriores || sorteiosAnteriores.length === 0) {
    return { anterior: [], retrasada: [] };
  }

  const carregarPares = async (sorteioId: string): Promise<ParReferencia[]> => {
    const { data } = await db
      .from("sorteio_alocacoes")
      .select("time, inscricoes!inner(membro_id)")
      .eq("sorteio_id", sorteioId);

    return (data ?? [])
      .map((row) => {
        const insc = Array.isArray(row.inscricoes)
          ? row.inscricoes[0]
          : row.inscricoes;
        if (!insc?.membro_id) return null;
        return {
          membroId: insc.membro_id as string,
          time: row.time as TimeLetra,
        };
      })
      .filter((p): p is ParReferencia => p !== null);
  };

  const anterior = await carregarPares(sorteiosAnteriores[0].id);
  const retrasada = sorteiosAnteriores[1]
    ? await carregarPares(sorteiosAnteriores[1].id)
    : [];

  return { anterior, retrasada };
}

/**
 * Carrega todos os titulares ativos do jogo com estrelas e status de pagamento.
 * Convidados entram sem estrelas (null) até ADM ou Fiscal definir (1 a 5).
 */
export async function obterTitularesParaSorteio(jogoId: string) {
  const { data } = await getDb()
    .from("inscricoes")
    .select(
      "id, membro_id, eh_convidado, convidado_nome, convidado_estrelas, ordem, posicao, status_pagamento, membro:membros!inscricoes_membro_id_fkey(apelido, estrelas)",
    )
    .eq("jogo_id", jogoId)
    .eq("situacao", "ativa")
    .eq("tipo", "titular")
    .order("ordem", { ascending: true });

  return (data ?? []).map((r) => {
    const m = Array.isArray(r.membro) ? r.membro[0] : r.membro;
    const ehConvidado = Boolean(r.eh_convidado);
    const posicao = r.posicao as "linha" | "goleiro";
    return {
      inscricaoId: r.id as string,
      membroId: (r.membro_id as string | null) ?? `convidado:${r.id}`,
      apelido: ehConvidado
        ? ((r.convidado_nome as string | null) ?? "Convidado")
        : ((m?.apelido as string | null) ?? "Jogador"),
      posicao,
      estrelas:
        posicao === "goleiro"
          ? null
          : ehConvidado
            ? ((r.convidado_estrelas as number | null) ?? null)
            : ((m?.estrelas as number | null) ?? null),
      ehConvidado,
      status_pagamento: r.status_pagamento as string,
    };
  });
}

/**
 * Carrega convidados ativos na fila de suplentes para que ADM ou Fiscal
 * já possam definir estrelas antes mesmo de uma eventual promoção.
 */
export async function obterSuplentesConvidadosParaSorteio(jogoId: string) {
  const { data } = await getDb()
    .from("inscricoes")
    .select(
      "id, convidado_nome, convidado_estrelas, ordem, posicao, status_pagamento",
    )
    .eq("jogo_id", jogoId)
    .eq("situacao", "ativa")
    .eq("tipo", "suplente")
    .eq("eh_convidado", true)
    .order("ordem", { ascending: true });

  return (data ?? []).map((r) => {
    const posicao = r.posicao as "linha" | "goleiro";
    return {
      inscricaoId: r.id as string,
      apelido: (r.convidado_nome as string | null) ?? "Convidado",
      posicao,
      estrelas:
        posicao === "goleiro"
          ? null
          : ((r.convidado_estrelas as number | null) ?? null),
      status_pagamento: r.status_pagamento as string,
    };
  });
}

/**
 * Avalia um sorteio existente (regras duras, penalidades, repetição e alerta).
 */
export async function avaliarSorteioCompleto(sorteioId: string) {
  const db = getDb();
  const { data: sorteio } = await db
    .from("sorteios")
    .select(
      "id, jogo_id, versao, tipo, status, permitir_incompleto, justificativa_repeticao, confirmado_em, jogos!inner(grupo_id, data_hora, grupos!inner(config))",
    )
    .eq("id", sorteioId)
    .maybeSingle();

  if (!sorteio) return null;

  const jogo = Array.isArray(sorteio.jogos) ? sorteio.jogos[0] : sorteio.jogos;
  const grupo = Array.isArray(jogo.grupos) ? jogo.grupos[0] : jogo.grupos;
  const configSorteio = extrairConfigSorteio(grupo?.config);

  const titulares = await obterTitularesParaSorteio(sorteio.jogo_id);
  const mapaTitular = new Map<string, (typeof titulares)[number]>(
    titulares.map((t) => [t.inscricaoId, t]),
  );

  const { data: alocRows } = await db
    .from("sorteio_alocacoes")
    .select("id, inscricao_id, time, papel")
    .eq("sorteio_id", sorteioId);

  const alocacoes: AlocacaoSorteio[] = (alocRows ?? [])
    .filter((a) => mapaTitular.has(a.inscricao_id))
    .map((a) => {
      const t = mapaTitular.get(a.inscricao_id)!;
      return {
        inscricaoId: a.inscricao_id,
        membroId: t.membroId,
        time: a.time as TimeLetra,
        papel: a.papel as "goleiro" | "linha",
        estrelas: t.estrelas,
        ehConvidado: t.ehConvidado,
      };
    });

  const refs = await obterReferenciasRepeticao(jogo.grupo_id, sorteio.jogo_id);
  const repAnterior = calcularIndiceRepeticao(alocacoes, refs.anterior);
  const repRetrasada = calcularIndiceRepeticao(alocacoes, refs.retrasada);
  const alertaRepeticao = avaliarAlertaRepeticao(
    repAnterior.indicePercentual,
    repRetrasada.indicePercentual,
    configSorteio.limiteRepeticao,
  );

  const jogadoresPorTime = configSorteio.jogadoresLinhaPorTime + 1;
  const validacaoDura = validarRegrasDuras(alocacoes, {
    permitirIncompleto: Boolean(sorteio.permitir_incompleto),
    jogadoresPorTime,
  });
  const penalidades = calcularPenalidades(
    alocacoes,
    repAnterior.indicePercentual,
    configSorteio,
  );

  // Atualiza métricas no registro do sorteio
  await db
    .from("sorteios")
    .update({
      indice_repeticao: repAnterior.indicePercentual,
      penalidade_total: penalidades.total,
    })
    .eq("id", sorteioId);

  return {
    sorteio: {
      id: sorteio.id,
      jogo_id: sorteio.jogo_id,
      grupo_id: jogo.grupo_id as string,
      versao: sorteio.versao,
      tipo: sorteio.tipo,
      status: sorteio.status,
      permitir_incompleto: Boolean(sorteio.permitir_incompleto),
      justificativa_repeticao: sorteio.justificativa_repeticao,
      confirmado_em: sorteio.confirmado_em,
      indice_repeticao: repAnterior.indicePercentual,
      penalidade_total: penalidades.total,
    },
    titulares,
    alocacoes: alocacoes.map((a) => ({
      ...a,
      apelido: mapaTitular.get(a.inscricaoId)?.apelido ?? "",
    })),
    validacaoDura,
    penalidades,
    repeticao: {
      anterior: repAnterior,
      retrasada: repRetrasada,
      alerta: alertaRepeticao,
    },
  };
}

/**
 * PRD 9.9:
 * Se um titular entra ou sai depois da confirmação do sorteio,
 * o sorteio confirmado passa automaticamente para `desatualizado`.
 */
export async function marcarSorteioDesatualizadoSeConfirmado(
  jogoId: string,
  grupoId: string,
  usuarioId?: string | null,
): Promise<boolean> {
  const db = getDb();
  const { data: atualizados } = await db
    .from("sorteios")
    .update({ status: "desatualizado" })
    .eq("jogo_id", jogoId)
    .eq("status", "confirmado")
    .select("id");

  if (!atualizados || atualizados.length === 0) return false;

  for (const s of atualizados) {
    await registrarLog({
      grupoId,
      usuarioId: usuarioId ?? null,
      acao: "sorteio_desatualizado",
      entidade: "sorteios",
      entidadeId: s.id,
      antes: { status: "confirmado" },
      depois: { status: "desatualizado" },
    });
  }

  const fiscaisAdms = await obterFiscaisEAdmsDoGrupo(grupoId);
  await criarAvisoENotificar({
    grupoId,
    tipo: "sorteio_desatualizado",
    texto:
      "⚠️ O sorteio ficou desatualizado após alteração na lista de titulares. Fiscal ou ADM precisa revisar os times.",
    tituloPush: "Sorteio desatualizado",
    urlPush: "/gestao/sorteio",
    destinatariosUsuarioIds: fiscaisAdms,
  });

  return true;
}

export type TitularSorteio = JogadorSorteio & { status_pagamento: string };
