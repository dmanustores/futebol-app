import { ehStatusPagamentoConfirmadoNaPromocao } from "./pagamento.ts";

export const MAX_TITULARES = 15;
export const MAX_INSCRITOS = 20;
export const JANELA_SUPLENTE_PADRAO_MIN = 10;

export interface InscricaoDominio {
  id: string;
  membro_id: string | null;
  eh_convidado?: boolean;
  tipo: "titular" | "suplente";
  ordem: number;
  situacao: "ativa" | "cancelada" | "removida_nao_pago" | "removida_adm";
  forma_pagamento: "pix" | "dinheiro" | "cartao";
  status_pagamento: "pendente" | "pago" | "local" | "contestado" | "mensalista";
  prazo_pagamento: string | null;
  promovido_em: string | null;
  com_advertencia: boolean;
}

export interface ContextoPromocao {
  agora: Date;
  prazoPagamentoPadrao: Date;
  limitePromocao: Date;
  janelaSuplenteMinutos?: number;
  maxTitulares?: number;
  promoverSuplenteAntesPrazo?: boolean;
}

export interface PromocaoGerada {
  inscricaoId: string;
  membroId: string | null;
  novaOrdemTitular: number;
  novoPrazoPagamento: string | null;
  promovidoEm: string;
  jaConfirmadoNoLocal: boolean;
  pagamentoLocal: boolean;
}

export interface RebaixamentoNaoPago {
  inscricaoId: string;
  membroId: string | null;
  novaOrdemSuplente: number;
  prazoPagamentoExpirado: string;
}

export interface ResultadoCicloPromocao {
  removidosNaoPagosIds: string[];
  rebaixadosNaoPagos: RebaixamentoNaoPago[];
  promovidos: PromocaoGerada[];
  inscricoes: InscricaoDominio[];
}

export function ehSuplenteRebaixadoNaoPago(
  item: Pick<InscricaoDominio, "prazo_pagamento" | "status_pagamento">,
): boolean {
  return Boolean(item.prazo_pagamento) && item.status_pagamento === "pendente";
}

/**
 * Ordena a fila de suplentes:
 * 1. Membros regulares (por ordem)
 * 2. Membros com advertência ativa (por ordem)
 * 3. Convidados (atrás dos membros do grupo, por ordem)
 * 4. Jogadores movidos da lista de titulares por não pagamento (em último lugar, por ordem; sem gerar advertência)
 */
export function ordenarFilaSuplentes<
  T extends Pick<InscricaoDominio, "com_advertencia" | "ordem"> & {
    eh_convidado?: boolean;
    prazo_pagamento?: string | null;
    status_pagamento?: InscricaoDominio["status_pagamento"];
  },
>(suplentes: T[]): T[] {
  const prioridade = (item: T) => {
    if (
      Boolean(item.prazo_pagamento) &&
      item.status_pagamento === "pendente"
    ) {
      return 3;
    }
    if (item.eh_convidado) {
      return 2;
    }
    if (item.com_advertencia) {
      return 1;
    }
    return 0;
  };

  return [...suplentes].sort((a, b) => {
    const pa = prioridade(a);
    const pb = prioridade(b);
    if (pa !== pb) {
      return pa - pb;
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
  maxTitulares?: number;
  maxInscritos?: number;
}): { ok: true; tipo: "titular" | "suplente" } | { ok: false; erro: "lista_lotada" } {
  const maxTitulares = params.maxTitulares ?? MAX_TITULARES;
  const maxInscritos = params.maxInscritos ?? MAX_INSCRITOS;
  if (params.totalAtivos >= maxInscritos) {
    return { ok: false, erro: "lista_lotada" };
  }
  if (params.comAdvertencia) {
    return { ok: true, tipo: "suplente" };
  }
  return {
    ok: true,
    tipo: params.titularesAtivos < maxTitulares ? "titular" : "suplente",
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
 * Executa um passo de rebaixamento de titulares com Pix vencido para o último lugar
 * da lista de suplentes (sem gerar advertência/punição) e promoção dos suplentes
 * disponíveis na fila, de forma pura e determinística.
 */
export function processarRemocoesEPromocoes(
  inscricoesIniciais: InscricaoDominio[],
  ctx: ContextoPromocao,
): ResultadoCicloPromocao {
  const janela = ctx.janelaSuplenteMinutos ?? JANELA_SUPLENTE_PADRAO_MIN;
  const lista: InscricaoDominio[] = inscricoesIniciais.map((i) => ({ ...i }));
  const removidosNaoPagosIds: string[] = [];
  const rebaixadosNaoPagos: RebaixamentoNaoPago[] = [];
  const promovidos: PromocaoGerada[] = [];

  let maiorOrdemSuplente = lista
    .filter((i) => i.tipo === "suplente")
    .reduce((max, i) => Math.max(max, i.ordem), 0);

  // 1. Move titulares ativos com Pix pendente cujo prazo venceu para o fim da fila de suplentes
  //    (sem gerar advertência/punição)
  const titularesOrdenados = lista
    .filter((i) => i.situacao === "ativa" && i.tipo === "titular")
    .sort((a, b) => a.ordem - b.ordem);

  for (const item of titularesOrdenados) {
    if (item.status_pagamento !== "pendente") continue;

    const prazo = item.prazo_pagamento
      ? new Date(item.prazo_pagamento)
      : ctx.prazoPagamentoPadrao;

    if (ctx.agora.getTime() >= prazo.getTime()) {
      maiorOrdemSuplente += 1;
      const prazoExpiradoIso = prazo.toISOString();
      item.tipo = "suplente";
      item.ordem = maiorOrdemSuplente;
      item.promovido_em = null;
      item.prazo_pagamento = prazoExpiradoIso;

      removidosNaoPagosIds.push(item.id);
      rebaixadosNaoPagos.push({
        inscricaoId: item.id,
        membroId: item.membro_id,
        novaOrdemSuplente: maiorOrdemSuplente,
        prazoPagamentoExpirado: prazoExpiradoIso,
      });
    }
  }

  // 2. Promove suplentes elegíveis na ordem (sem advertência primeiro) enquanto houver vaga < 15 e horário <= 16:20.
  //    Suplentes recém-movidos por não pagamento que ainda não pagaram não sobem automaticamente de volta.
  if (podePromoverSuplente(ctx.agora, ctx.limitePromocao)) {
    let titularesAtivos = lista.filter(
      (i) => i.situacao === "ativa" && i.tipo === "titular",
    ).length;

    let maiorOrdemTitular = lista
      .filter((i) => i.tipo === "titular")
      .reduce((max, i) => Math.max(max, i.ordem), 0);

    const aposPrazoPagamento =
      ctx.agora.getTime() >= ctx.prazoPagamentoPadrao.getTime();
    const podePromoverMembroSuplente =
      aposPrazoPagamento || Boolean(ctx.promoverSuplenteAntesPrazo);
    const podePromoverConvidados = aposPrazoPagamento;

    const filaSuplentes = podePromoverMembroSuplente
      ? ordenarFilaSuplentes(
          lista.filter(
            (i) =>
              i.situacao === "ativa" &&
              i.tipo === "suplente" &&
              !ehSuplenteRebaixadoNaoPago(i) &&
              (!i.eh_convidado || podePromoverConvidados),
          ),
        )
      : [];

    const maxTitulares = ctx.maxTitulares ?? MAX_TITULARES;
    for (const suplente of filaSuplentes) {
      if (titularesAtivos >= maxTitulares) break;

      maiorOrdemTitular += 1;
      titularesAtivos += 1;

      const jaConfirmadoNoLocal = ehStatusPagamentoConfirmadoNaPromocao(
        suplente.status_pagamento,
      );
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
        pagamentoLocal: suplente.status_pagamento === "local",
      });
    }
  }

  return {
    removidosNaoPagosIds,
    rebaixadosNaoPagos,
    promovidos,
    inscricoes: lista,
  };
}
