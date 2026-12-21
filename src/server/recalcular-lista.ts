import { calcularLimitesListaGrupo } from "@/src/schemas/grupos";
import { getDb } from "@/src/server/db";

export interface ResultadoRecalculoLista {
  ok: true;
  jogoAfetado: boolean;
  sorteiosZerados: number;
  promovidosATitular: number;
  movidosASuplente: number;
  novoStatusJogo?: string;
}

export interface ErroRecalculoLista {
  ok: false;
  status: number;
  codigo: "requer_confirmacao_zerar_sorteio" | "partidas_em_andamento" | "falha_banco";
  erro: string;
  qtdSorteios?: number;
}

/**
 * Recalcula a lista do jogo ativo do grupo após alteração de quantidade de times,
 * jogadores por time ou vagas de suplentes:
 * - Se houver sorteios no jogo atual e a estrutura dos times mudou, exige confirmação para zerá-los.
 * - Promove suplentes automaticamente quando vagas titulares aumentam (ex.: 3 -> 4 times).
 * - Rebaixa titulares excedentes para suplente quando vagas titulares diminuem.
 * - Atualiza o status do jogo (aberto <-> fechado) conforme a nova capacidade total.
 */
export async function verificarERecalcularListaGrupo(params: {
  grupoId: string;
  novaConfig: unknown;
  alterouEstruturaTimes: boolean;
  confirmarZerarSorteio: boolean;
}): Promise<ResultadoRecalculoLista | ErroRecalculoLista> {
  const { grupoId, novaConfig, alterouEstruturaTimes, confirmarZerarSorteio } = params;
  const db = getDb();

  const { data: jogo, error: erroJogo } = await db
    .from("jogos")
    .select("id, status")
    .eq("grupo_id", grupoId)
    .in("status", ["agendado", "aberto", "fechado"])
    .order("data_hora", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (erroJogo) {
    return {
      ok: false,
      status: 500,
      codigo: "falha_banco",
      erro: "Erro ao consultar jogo atual do grupo.",
    };
  }

  if (!jogo) {
    return {
      ok: true,
      jogoAfetado: false,
      sorteiosZerados: 0,
      promovidosATitular: 0,
      movidosASuplente: 0,
    };
  }

  let sorteiosZerados = 0;

  if (alterouEstruturaTimes) {
    const { data: sorteios, error: erroSorteios } = await db
      .from("sorteios")
      .select("id")
      .eq("jogo_id", jogo.id);

    if (erroSorteios) {
      return {
        ok: false,
        status: 500,
        codigo: "falha_banco",
        erro: "Erro ao verificar sorteios existentes.",
      };
    }

    const qtdSorteios = sorteios?.length ?? 0;
    if (qtdSorteios > 0) {
      const { count: qtdPartidas } = await db
        .from("partidas")
        .select("id", { count: "exact", head: true })
        .eq("jogo_id", jogo.id);

      if ((qtdPartidas ?? 0) > 0) {
        return {
          ok: false,
          status: 409,
          codigo: "partidas_em_andamento",
          erro: "Já existem partidas registradas neste jogo. Não é possível alterar a quantidade de times agora.",
        };
      }

      if (!confirmarZerarSorteio) {
        return {
          ok: false,
          status: 409,
          codigo: "requer_confirmacao_zerar_sorteio",
          erro: `Este jogo já possui ${qtdSorteios} sorteio(s) gerado(s). Alterar os times vai zerar os sorteios atuais. Confirme para continuar.`,
          qtdSorteios,
        };
      }

      const { error: erroDel } = await db
        .from("sorteios")
        .delete()
        .eq("jogo_id", jogo.id);

      if (erroDel) {
        return {
          ok: false,
          status: 500,
          codigo: "falha_banco",
          erro: "Erro ao zerar sorteios do jogo.",
        };
      }
      sorteiosZerados = qtdSorteios;
    }
  }

  const limites = calcularLimitesListaGrupo(novaConfig);

  const { data: inscricoes, error: erroInsc } = await db
    .from("inscricoes")
    .select("id, tipo, ordem, criado_em")
    .eq("jogo_id", jogo.id)
    .eq("situacao", "ativa")
    .order("ordem", { ascending: true })
    .order("criado_em", { ascending: true });

  if (erroInsc) {
    return {
      ok: false,
      status: 500,
      codigo: "falha_banco",
      erro: "Erro ao carregar inscrições para recálculo.",
    };
  }

  const lista = inscricoes ?? [];
  const titularesAtuais = lista.filter((i) => i.tipo === "titular");
  const suplentesAtuais = lista.filter((i) => i.tipo !== "titular");
  const ordenada = [...titularesAtuais, ...suplentesAtuais];

  let promovidosATitular = 0;
  let movidosASuplente = 0;
  let ordemTitular = 0;
  let ordemSuplente = 0;

  for (let idx = 0; idx < ordenada.length; idx += 1) {
    const insc = ordenada[idx];
    const novoTipo = idx < limites.vagasTitulares ? "titular" : "suplente";
    const novaOrdem =
      novoTipo === "titular" ? (ordemTitular += 1) : (ordemSuplente += 1);

    if (insc.tipo !== novoTipo || insc.ordem !== novaOrdem) {
      if (insc.tipo !== "titular" && novoTipo === "titular") {
        promovidosATitular += 1;
      } else if (insc.tipo === "titular" && novoTipo !== "titular") {
        movidosASuplente += 1;
      }

      await db
        .from("inscricoes")
        .update({ tipo: novoTipo, ordem: novaOrdem })
        .eq("id", insc.id);
    }
  }

  let novoStatusJogo = jogo.status;
  if (jogo.status === "aberto" && ordenada.length >= limites.vagasTotais) {
    novoStatusJogo = "fechado";
  } else if (jogo.status === "fechado" && ordenada.length < limites.vagasTotais) {
    novoStatusJogo = "aberto";
  }

  if (novoStatusJogo !== jogo.status) {
    await db
      .from("jogos")
      .update({ status: novoStatusJogo })
      .eq("id", jogo.id);
  }

  return {
    ok: true,
    jogoAfetado: true,
    sorteiosZerados,
    promovidosATitular,
    movidosASuplente,
    novoStatusJogo,
  };
}

/**
 * Compacta `ordem` sequencialmente (1..N) entre titulares ativos e suplentes ativos
 * de um jogo para eliminar buracos causados por cancelamentos ou promoções.
 * Retorna o mapa `inscricaoId -> novaOrdem`.
 */
export async function compactarOrdensAtivasJogo(
  jogoId: string,
): Promise<Map<string, number>> {
  const db = getDb();
  const mapa = new Map<string, number>();

  const { data: inscricoes, error } = await db
    .from("inscricoes")
    .select("id, tipo, ordem, criado_em")
    .eq("jogo_id", jogoId)
    .eq("situacao", "ativa")
    .order("ordem", { ascending: true })
    .order("criado_em", { ascending: true });

  if (error || !inscricoes) return mapa;

  let ordemTitular = 0;
  let ordemSuplente = 0;
  const atualizacoes: Array<{ id: string; ordem: number }> = [];

  for (const item of inscricoes) {
    const novaOrdem =
      item.tipo === "titular" ? (ordemTitular += 1) : (ordemSuplente += 1);
    mapa.set(item.id, novaOrdem);
    if (item.ordem !== novaOrdem) {
      atualizacoes.push({ id: item.id, ordem: novaOrdem });
    }
  }

  if (atualizacoes.length > 0) {
    await Promise.all(
      atualizacoes.map((u) =>
        db.from("inscricoes").update({ ordem: u.ordem }).eq("id", u.id),
      ),
    );
  }

  return mapa;
}
