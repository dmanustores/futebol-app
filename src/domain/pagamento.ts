import {
  criarDataNoFuso,
  obterPartesNoFuso,
  somarDiasCivis,
} from "./tempo.ts";

export interface InscricaoParaTrocaPagamento {
  situacao: string;
  tipo: "titular" | "suplente";
  status_pagamento: "pendente" | "pago" | "local" | "contestado" | "mensalista";
  prazo_pagamento: string | null;
}

/**
 * Indica se o status de pagamento de um titular é considerado regular para sorteio/fechamento.
 */
export function ehStatusPagamentoRegular(
  status: string | null | undefined,
): boolean {
  return status === "pago" || status === "local" || status === "mensalista";
}

/**
 * Indica se, ao promover um suplente, sua presença já está confirmada sem precisar de prazo Pix.
 */
export function ehStatusPagamentoConfirmadoNaPromocao(
  status: string | null | undefined,
): boolean {
  return status === "local" || status === "pago" || status === "mensalista";
}

/**
 * PRD 6.2 e 20:
 * A forma de pagamento pode ser trocada até o prazo de pagamento da própria inscrição.
 * Quem já enviou Pix pago ou é mensalista não troca a forma de pagamento.
 * Suplente ainda não promovido pode trocar livremente antes do prazo padrão.
 */
export function podeTrocarFormaPagamento(
  inscricao: InscricaoParaTrocaPagamento,
  agora: Date,
  prazoPadrao: Date,
): boolean {
  if (inscricao.situacao !== "ativa") return false;
  if (
    inscricao.status_pagamento === "pago" ||
    inscricao.status_pagamento === "mensalista"
  ) {
    return false;
  }

  const prazoEfetivo = inscricao.prazo_pagamento
    ? new Date(inscricao.prazo_pagamento)
    : prazoPadrao;

  return agora.getTime() < prazoEfetivo.getTime();
}

/**
 * Quarta-feira às 23:59 (no fuso do grupo) após o jogo:
 * os arquivos de comprovante do jogo são apagados, mantendo os dados em texto.
 */
export function calcularHorarioLimpezaComprovantes(
  dataHoraJogo: Date,
  fuso = "America/Sao_Paulo",
): Date {
  const p = obterPartesNoFuso(dataHoraJogo, fuso);
  // Próxima quarta-feira (diaSemana === 3) >= dia do jogo
  const diasAteQuarta = (3 - p.diaSemana + 7) % 7;
  const civilQuarta = somarDiasCivis(p.ano, p.mes, p.dia, diasAteQuarta);
  return criarDataNoFuso(
    civilQuarta.ano,
    civilQuarta.mes,
    civilQuarta.dia,
    23,
    59,
    fuso,
  );
}

export function comprovanteDeveSerLimpo(
  dataHoraJogo: Date,
  agora: Date,
  fuso = "America/Sao_Paulo",
): boolean {
  const horarioLimpeza = calcularHorarioLimpezaComprovantes(dataHoraJogo, fuso);
  return agora.getTime() >= horarioLimpeza.getTime();
}

export interface ResumoFinanceiro {
  totalPixArrecadado: number;
  totalLocalPrevisto: number;
  totalEstornado: number;
  quantidadePagosPix: number;
  quantidadeLocal: number;
  quantidadePendentes: number;
  quantidadeContestados: number;
  quantidadeMensalistas: number;
}

export function calcularResumoFinanceiro(
  inscricoes: Array<{
    situacao: string;
    tipo: string;
    status_pagamento: string;
  }>,
  pagamentos: Array<{
    valor: number;
    contestado: boolean;
    estornado: boolean;
  }>,
  valorJogo: number,
): ResumoFinanceiro {
  let totalPixArrecadado = 0;
  let totalEstornado = 0;

  for (const p of pagamentos) {
    const v = Number(p.valor) || 0;
    if (p.estornado) {
      totalEstornado += v;
    } else if (!p.contestado) {
      totalPixArrecadado += v;
    }
  }

  const titularesAtivos = inscricoes.filter(
    (i) => i.situacao === "ativa" && i.tipo === "titular",
  );
  const quantidadePagosPix = titularesAtivos.filter(
    (i) => i.status_pagamento === "pago",
  ).length;
  const quantidadeLocal = titularesAtivos.filter(
    (i) => i.status_pagamento === "local",
  ).length;
  const quantidadePendentes = titularesAtivos.filter(
    (i) => i.status_pagamento === "pendente",
  ).length;
  const quantidadeContestados = titularesAtivos.filter(
    (i) => i.status_pagamento === "contestado",
  ).length;
  const quantidadeMensalistas = titularesAtivos.filter(
    (i) => i.status_pagamento === "mensalista",
  ).length;

  return {
    totalPixArrecadado: Number(totalPixArrecadado.toFixed(2)),
    totalLocalPrevisto: Number((quantidadeLocal * valorJogo).toFixed(2)),
    totalEstornado: Number(totalEstornado.toFixed(2)),
    quantidadePagosPix,
    quantidadeLocal,
    quantidadePendentes,
    quantidadeContestados,
    quantidadeMensalistas,
  };
}

export const STATUS_RODADAS_ANTERIORES_FINANCEIRO = [
  "fechado",
  "sorteado",
  "encerrado",
] as const;

export const DIAS_RETENCAO_RODADAS_FINANCEIRO = 90;
export const LIMITE_RODADAS_ANTERIORES_FINANCEIRO = 12;

export interface RodadaFinanceiroItem {
  id: string;
  data_hora: string;
  valor: number;
  status: string;
}

const STATUS_VALIDOS_SET = new Set<string>(
  STATUS_RODADAS_ANTERIORES_FINANCEIRO,
);

/**
 * Filtra, ordena (mais recente primeiro) e limita até 12 rodadas dos últimos 90 dias
 * com status fechado, sorteado ou encerrado, excluindo o jogo da rodada atual.
 */
export function selecionarRodadasAnterioresFinanceiro(
  jogos: Array<{
    id: string;
    data_hora: string;
    valor: number | string;
    status: string;
  }>,
  params: {
    agora?: Date;
    dataHoraJogoAtualIso?: string | null;
    jogoAtualId?: string | null;
    limite?: number;
  } = {},
): RodadaFinanceiroItem[] {
  const agoraMs = (params.agora ?? new Date()).getTime();
  const limiteAntigoMs =
    agoraMs - DIAS_RETENCAO_RODADAS_FINANCEIRO * 24 * 60 * 60 * 1000;
  const limite = params.limite ?? LIMITE_RODADAS_ANTERIORES_FINANCEIRO;
  const dataAtualMs = params.dataHoraJogoAtualIso
    ? new Date(params.dataHoraJogoAtualIso).getTime()
    : null;

  return jogos
    .filter((j) => {
      if (!STATUS_VALIDOS_SET.has(j.status)) return false;
      if (params.jogoAtualId && j.id === params.jogoAtualId) return false;
      const ms = new Date(j.data_hora).getTime();
      if (!Number.isFinite(ms)) return false;
      if (ms < limiteAntigoMs) return false;
      if (dataAtualMs !== null && Number.isFinite(dataAtualMs) && ms === dataAtualMs) {
        return false;
      }
      return true;
    })
    .sort(
      (a, b) =>
        new Date(b.data_hora).getTime() - new Date(a.data_hora).getTime(),
    )
    .slice(0, limite)
    .map((j) => ({
      id: j.id,
      data_hora: j.data_hora,
      valor: Number(j.valor),
      status: j.status,
    }));
}

/**
 * Determina qual membro deve receber o crédito de estorno de uma inscrição:
 * - se for convidado, o crédito vai para quem o convidou;
 * - caso contrário, vai para o próprio membro inscrito.
 */
export function obterMembroDestinoCredito(inscricao: {
  eh_convidado?: boolean | null;
  membro_id?: string | null;
  convidado_por_membro_id?: string | null;
}): string | null {
  return inscricao.eh_convidado
    ? (inscricao.convidado_por_membro_id ?? null)
    : (inscricao.membro_id ?? null);
}
