export const MAX_TITULARES = 15;
export const MAX_INSCRITOS = 20;
export const JANELA_SUPLENTE_PADRAO_MIN = 10;

export interface InscricaoDominio {
  id: string;
  membro_id: string;
  tipo: "titular" | "suplente";
  ordem: number;
  situacao: "ativa" | "cancelada" | "removida_nao_pago" | "removida_adm";
  forma_pagamento: "pix" | "dinheiro" | "cartao";
  status_pagamento: "pendente" | "pago" | "local" | "contestado";
  prazo_pagamento: string | null;
  promovido_em: string | null;
  com_advertencia: boolean;
}

export interface ContextoPromocao {
  agora: Date;
  prazoPagamentoPadrao: Date;
  limitePromocao: Date;
  janelaSuplenteMinutos?: number;
}

export interface PromocaoGerada {
  inscricaoId: string;
  membroId: string;
  novaOrdemTitular: number;
  novoPrazoPagamento: string | null;
  promovidoEm: string;
  jaConfirmadoNoLocal: boolean;
}

export interface ResultadoCicloPromocao {
  removidosNaoPagosIds: string[];
  promovidos: PromocaoGerada[];
  inscricoes: InscricaoDominio[];
}

/**
 * PRD 5.2: Membro com advertência ativa entra sempre como suplente, no fim da fila
 * (atrás de todos os suplentes sem advertência).
 */
export function ordenarFilaSuplentes<
  T extends Pick<InscricaoDominio, "com_advertencia" | "ordem">,
>(suplentes: T[]): T[] {
  return [...suplentes].sort((a, b) => {
    if (a.com_advertencia !== b.com_advertencia) {
      return a.com_advertencia ? 1 : -1;
    }
    return a.ordem - b.ordem;
  });
}

/**
 * Decide o tipo da nova inscrição (titular ou suplente) respeitando limite de 20
 * e a regra do advertido (sempre suplente).
 */
export function decidirTipoInscricao(params: {
  titularesAtivos: number;
  totalAtivos: number;
  comAdvertencia: boolean;
}): { ok: true; tipo: "titular" | "suplente" } | { ok: false; erro: "lista_lotada" } {
  if (params.totalAtivos >= MAX_INSCRITOS) {
    return { ok: false, erro: "lista_lotada" };
  }
  if (params.comAdvertencia) {
    return { ok: true, tipo: "suplente" };
  }
  return {
    ok: true,
    tipo: params.titularesAtivos < MAX_TITULARES ? "titular" : "suplente",
  };
}

/**
 * PRD 7: O próprio jogador pode cancelar até o prazo de pagamento (segunda 16:00).
 * Depois disso, somente o ADM pode remover.
 */
export function podeJogadorCancelar(
  agora: Date,
  prazoPagamentoPadrao: Date,
): boolean {
  return agora.getTime() < prazoPagamentoPadrao.getTime();
}

/**
 * PRD 4.2: A última promoção automática acontece até as 16:20 (limitePromocao).
 */
export function podePromoverSuplente(
  agora: Date,
  limitePromocao: Date,
): boolean {
  return agora.getTime() <= limitePromocao.getTime();
}

/**
 * PRD 4.2:
 * - Promoção antes das 16:00: prazo é segunda às 16:00.
 * - Promoção a partir das 16:00: prazo é 10 minutos a partir do momento da promoção.
 */
export function calcularPrazoPagamentoPromocao(
  agora: Date,
  prazoPagamentoPadrao: Date,
  janelaSuplenteMinutos = JANELA_SUPLENTE_PADRAO_MIN,
): Date {
  if (agora.getTime() < prazoPagamentoPadrao.getTime()) {
    return new Date(prazoPagamentoPadrao.getTime());
  }
  return new Date(agora.getTime() + janelaSuplenteMinutos * 60 * 1000);
}

/**
 * Executa um passo de remoção de titulares com Pix vencido e promoção dos suplentes
 * disponíveis na fila, de forma pura e determinística.
 */
export function processarRemocoesEPromocoes(
  inscricoesIniciais: InscricaoDominio[],
  ctx: ContextoPromocao,
): ResultadoCicloPromocao {
  const janela = ctx.janelaSuplenteMinutos ?? JANELA_SUPLENTE_PADRAO_MIN;
  const lista: InscricaoDominio[] = inscricoesIniciais.map((i) => ({ ...i }));
  const removidosNaoPagosIds: string[] = [];
  const promovidos: PromocaoGerada[] = [];

  // 1. Remove titulares ativos com Pix pendente cujo prazo venceu
  for (const item of lista) {
    if (item.situacao !== "ativa" || item.tipo !== "titular") continue;
    if (item.status_pagamento !== "pendente") continue;

    const prazo = item.prazo_pagamento
      ? new Date(item.prazo_pagamento)
      : ctx.prazoPagamentoPadrao;

    if (ctx.agora.getTime() >= prazo.getTime()) {
      item.situacao = "removida_nao_pago";
      removidosNaoPagosIds.push(item.id);
    }
  }

  // 2. Promove suplentes na ordem (sem advertência primeiro) enquanto houver vaga < 15 e horário <= 16:20
  if (podePromoverSuplente(ctx.agora, ctx.limitePromocao)) {
    let titularesAtivos = lista.filter(
      (i) => i.situacao === "ativa" && i.tipo === "titular",
    ).length;

    let maiorOrdemTitular = lista
      .filter((i) => i.tipo === "titular")
      .reduce((max, i) => Math.max(max, i.ordem), 0);

    const filaSuplentes = ordenarFilaSuplentes(
      lista.filter((i) => i.situacao === "ativa" && i.tipo === "suplente"),
    );

    for (const suplente of filaSuplentes) {
      if (titularesAtivos >= MAX_TITULARES) break;

      maiorOrdemTitular += 1;
      titularesAtivos += 1;

      const jaConfirmadoNoLocal = suplente.status_pagamento === "local";
      const novoPrazo = jaConfirmadoNoLocal
        ? null
        : calcularPrazoPagamentoPromocao(
            ctx.agora,
            ctx.prazoPagamentoPadrao,
            janela,
          ).toISOString();

      suplente.tipo = "titular";
      suplente.ordem = maiorOrdemTitular;
      suplente.promovido_em = ctx.agora.toISOString();
      suplente.prazo_pagamento = novoPrazo;

      promovidos.push({
        inscricaoId: suplente.id,
        membroId: suplente.membro_id,
        novaOrdemTitular: maiorOrdemTitular,
        novoPrazoPagamento: novoPrazo,
        promovidoEm: suplente.promovido_em,
        jaConfirmadoNoLocal,
      });
    }
  }

  return {
    removidosNaoPagosIds,
    promovidos,
    inscricoes: lista,
  };
}
