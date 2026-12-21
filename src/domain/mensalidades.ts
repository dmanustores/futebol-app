import { obterPartesNoFuso } from "./tempo.ts";

export type TipoCobrancaMembro = "avulso" | "mensalista";
export type StatusMensalidadeMembro = "pendente" | "pago" | "isento";

export interface ResultadoElegibilidadeMensalista {
  modo: "avulso" | "mensalista_liberado" | "mensalidade_vencida";
  /**
   * Verdadeiro quando o mensalista ainda está dentro do prazo de vencimento
   * mas com o mês em aberto (pode entrar como mensalista e pagar depois).
   */
  mensalidadeEmAbertoNoPrazo: boolean;
  ano: number;
  mes: number;
  diaVencimento: number;
}

/**
 * Normaliza o dia de vencimento da mensalidade entre 1 e 28.
 */
export function normalizarDiaVencimentoMensalidade(dia: unknown): number {
  if (typeof dia === "number" && Number.isInteger(dia) && dia >= 1 && dia <= 28) {
    return dia;
  }
  return 10;
}

/**
 * Verifica se a mensalidade da competência (ano, mes) já passou do dia de vencimento
 * considerando o fuso horário do grupo.
 */
export function estaMensalidadeVencida(
  agora: Date,
  ano: number,
  mes: number,
  diaVencimento: number,
  fuso = "America/Sao_Paulo",
): boolean {
  const hoje = obterPartesNoFuso(agora, fuso);
  if (hoje.ano > ano) return true;
  if (hoje.ano < ano) return false;
  if (hoje.mes > mes) return true;
  if (hoje.mes < mes) return false;
  return hoje.dia > normalizarDiaVencimentoMensalidade(diaVencimento);
}

/**
 * Avalia se um membro pode entrar na lista como mensalista, se está bloqueado
 * por mensalidade vencida (podendo optar pelo avulso) ou se segue o fluxo avulso.
 */
export function avaliarElegibilidadeMensalista(params: {
  mensalidadeAtiva: boolean;
  tipoCobranca: TipoCobrancaMembro;
  statusMensalidade: StatusMensalidadeMembro | null | undefined;
  diaVencimento?: number | null;
  agora: Date;
  dataJogo: Date;
  fuso?: string;
}): ResultadoElegibilidadeMensalista {
  const fuso = params.fuso || "America/Sao_Paulo";
  const partesJogo = obterPartesNoFuso(params.dataJogo, fuso);
  const diaVenc = normalizarDiaVencimentoMensalidade(params.diaVencimento);

  if (!params.mensalidadeAtiva || params.tipoCobranca !== "mensalista") {
    return {
      modo: "avulso",
      mensalidadeEmAbertoNoPrazo: false,
      ano: partesJogo.ano,
      mes: partesJogo.mes,
      diaVencimento: diaVenc,
    };
  }

  if (
    params.statusMensalidade === "pago" ||
    params.statusMensalidade === "isento"
  ) {
    return {
      modo: "mensalista_liberado",
      mensalidadeEmAbertoNoPrazo: false,
      ano: partesJogo.ano,
      mes: partesJogo.mes,
      diaVencimento: diaVenc,
    };
  }

  const vencida = estaMensalidadeVencida(
    params.agora,
    partesJogo.ano,
    partesJogo.mes,
    diaVenc,
    fuso,
  );

  if (vencida) {
    return {
      modo: "mensalidade_vencida",
      mensalidadeEmAbertoNoPrazo: false,
      ano: partesJogo.ano,
      mes: partesJogo.mes,
      diaVencimento: diaVenc,
    };
  }

  return {
    modo: "mensalista_liberado",
    mensalidadeEmAbertoNoPrazo: true,
    ano: partesJogo.ano,
    mes: partesJogo.mes,
    diaVencimento: diaVenc,
  };
}
