import {
  criarDataNoFuso,
  obterPartesNoFuso,
  somarDiasCivis,
} from "./tempo.ts";

export interface InscricaoParaTrocaPagamento {
  situacao: string;
  tipo: "titular" | "suplente";
  status_pagamento: "pendente" | "pago" | "local" | "contestado";
  prazo_pagamento: string | null;
}

/**
 * PRD 6.2 e 20:
 * A forma de pagamento pode ser trocada até o prazo de pagamento da própria inscrição.
 * Quem já enviou Pix pago não troca a forma de pagamento.
 * Suplente ainda não promovido pode trocar livremente antes do prazo padrão.
 */
export function podeTrocarFormaPagamento(
  inscricao: InscricaoParaTrocaPagamento,
  agora: Date,
  prazoPadrao: Date,
): boolean {
  if (inscricao.situacao !== "ativa") return false;
  if (inscricao.status_pagamento === "pago") return false;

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

  return {
    totalPixArrecadado: Number(totalPixArrecadado.toFixed(2)),
    totalLocalPrevisto: Number((quantidadeLocal * valorJogo).toFixed(2)),
    totalEstornado: Number(totalEstornado.toFixed(2)),
    quantidadePagosPix,
    quantidadeLocal,
    quantidadePendentes,
    quantidadeContestados,
  };
}
