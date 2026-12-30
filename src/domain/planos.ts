/**
 * Regras centrais de planos (Basic / PRO), Trial gratuito, carência e permissões
 * por grupo do Peneira FC.
 *
 * IMPORTANTE: Este módulo define as regras puras de negócio. O bloqueio efetivo
 * nas rotas só deve ser ativado quando a flag de cobrança estiver habilitada.
 */

export type PlanoAssinatura = "basic" | "pro";
export type StatusPlanoGrupo =
  | "trial"
  | "ativo"
  | "carencia"
  | "bloqueado"
  | "cortesia";

export const TRIAL_DIAS_PADRAO = 15;
export const CARENCIA_DIAS_POS_VENCIMENTO = 3;
export const CICLO_ASSINATURA_DIAS = 30;
export const PRAZO_ARREPENDIMENTO_DIAS = 7;

export const PRECOS_PLANOS: Record<PlanoAssinatura, number> = {
  basic: 19.9,
  pro: 39.9,
};

export const NOMES_PLANOS: Record<PlanoAssinatura, string> = {
  basic: "Basic",
  pro: "PRO",
};

export const LIMITES_BASIC = {
  maxConvidadosPorJogo: 5,
  maxTimes: 3,
  maxSorteiosAutomaticos: 2,
  maxAdms: 1,
} as const;

export const LIMITES_PRO = {
  maxTimes: 4,
  maxSorteiosAutomaticos: 4,
} as const;

export interface DadosAssinaturaGrupo {
  plano?: string | null;
  plano_status?: string | null;
  trial_ate?: string | null;
  plano_valido_ate?: string | null;
}

export interface SituacaoPlanoGrupo {
  planoContratado: PlanoAssinatura;
  planoEfetivo: PlanoAssinatura;
  statusEfetivo: StatusPlanoGrupo;
  emTrial: boolean;
  emCarencia: boolean;
  listaBloqueada: boolean;
  isentoCobranca: boolean;
  venceEm: string | null;
  diasRestantes: number | null;
  diasCarenciaRestantes: number | null;
}

export interface PermissoesPlanoGrupo {
  jogosIlimitados: boolean;
  maxConvidadosPorJogo: number | null;
  podeAlterarLimiteConvidados: boolean;
  maxTimes: number;
  maxSorteiosAutomaticos: number;
  permiteAjusteManualSorteio: boolean;
  permiteMontagemManualCompleta: boolean;
  permiteCaixaMensal: boolean;
  permiteMensalistas: boolean;
  permiteMercadoPago: boolean;
  permiteValidacaoIa: boolean;
  permitePartidasAoVivo: boolean;
  permiteGolPorVoz: boolean;
  permiteHistoricoPartidas: boolean;
  permiteRankingECarta: boolean;
  permiteBotWhatsapp: boolean;
  permiteMensagensBoleiras: boolean;
  permiteEditarMensagensBot: boolean;
  maxAdms: number | null;
  permiteLogs: boolean;
}

const MS_POR_DIA = 24 * 60 * 60 * 1000;

export function normalizarPlanoAssinatura(raw: unknown): PlanoAssinatura {
  if (raw === "basic") return "basic";
  return "pro";
}

export function normalizarStatusPlano(raw: unknown): StatusPlanoGrupo {
  if (
    raw === "trial" ||
    raw === "ativo" ||
    raw === "carencia" ||
    raw === "bloqueado" ||
    raw === "cortesia"
  ) {
    return raw;
  }
  return "cortesia";
}

/**
 * Calcula a situação vigente do plano do grupo considerando:
 * - Cortesia: sempre PRO (ou plano definido) sem vencimento nem bloqueio.
 * - Trial (15 dias): libera PRO completo até `trial_ate`, +3 dias de carência, depois bloqueia lista.
 * - Ativo (ciclo 30 dias): libera o plano contratado até `plano_valido_ate`, +3 dias de carência, depois bloqueia lista.
 */
export function calcularSituacaoPlano(
  dados: DadosAssinaturaGrupo,
  agora: Date = new Date(),
): SituacaoPlanoGrupo {
  const planoContratado = normalizarPlanoAssinatura(dados.plano);
  const statusBase = normalizarStatusPlano(dados.plano_status);

  if (statusBase === "cortesia") {
    return {
      planoContratado,
      planoEfetivo: planoContratado,
      statusEfetivo: "cortesia",
      emTrial: false,
      emCarencia: false,
      listaBloqueada: false,
      isentoCobranca: true,
      venceEm: null,
      diasRestantes: null,
      diasCarenciaRestantes: null,
    };
  }

  const emTrialBase = statusBase === "trial";
  const dataReferenciaIso = emTrialBase
    ? dados.trial_ate ?? null
    : dados.plano_valido_ate ?? null;

  if (!dataReferenciaIso) {
    return {
      planoContratado,
      planoEfetivo: emTrialBase ? "pro" : planoContratado,
      statusEfetivo: statusBase === "bloqueado" ? "bloqueado" : statusBase,
      emTrial: emTrialBase,
      emCarencia: statusBase === "carencia",
      listaBloqueada: statusBase === "bloqueado",
      isentoCobranca: false,
      venceEm: null,
      diasRestantes: null,
      diasCarenciaRestantes: null,
    };
  }

  const venceMs = new Date(dataReferenciaIso).getTime();
  if (!Number.isFinite(venceMs)) {
    return {
      planoContratado,
      planoEfetivo: emTrialBase ? "pro" : planoContratado,
      statusEfetivo: "bloqueado",
      emTrial: emTrialBase,
      emCarencia: false,
      listaBloqueada: true,
      isentoCobranca: false,
      venceEm: null,
      diasRestantes: 0,
      diasCarenciaRestantes: 0,
    };
  }

  const agoraMs = agora.getTime();
  const planoEfetivo: PlanoAssinatura = emTrialBase ? "pro" : planoContratado;

  if (agoraMs <= venceMs) {
    const diasRestantes = Math.max(1, Math.ceil((venceMs - agoraMs) / MS_POR_DIA));
    return {
      planoContratado,
      planoEfetivo,
      statusEfetivo: emTrialBase ? "trial" : "ativo",
      emTrial: emTrialBase,
      emCarencia: false,
      listaBloqueada: false,
      isentoCobranca: false,
      venceEm: dataReferenciaIso,
      diasRestantes,
      diasCarenciaRestantes: null,
    };
  }

  const fimCarenciaMs = venceMs + CARENCIA_DIAS_POS_VENCIMENTO * MS_POR_DIA;
  if (agoraMs <= fimCarenciaMs) {
    const diasCarenciaRestantes = Math.max(
      1,
      Math.ceil((fimCarenciaMs - agoraMs) / MS_POR_DIA),
    );
    return {
      planoContratado,
      planoEfetivo,
      statusEfetivo: "carencia",
      emTrial: false,
      emCarencia: true,
      listaBloqueada: false,
      isentoCobranca: false,
      venceEm: dataReferenciaIso,
      diasRestantes: 0,
      diasCarenciaRestantes,
    };
  }

  return {
    planoContratado,
    planoEfetivo,
    statusEfetivo: "bloqueado",
    emTrial: false,
    emCarencia: false,
    listaBloqueada: true,
    isentoCobranca: false,
    venceEm: dataReferenciaIso,
    diasRestantes: 0,
    diasCarenciaRestantes: 0,
  };
}

/**
 * Retorna a matriz de permissões funcionais para o plano efetivo do grupo.
 */
export function obterPermissoesPlano(
  planoEfetivo: PlanoAssinatura,
): PermissoesPlanoGrupo {
  const isPro = planoEfetivo === "pro";

  return {
    jogosIlimitados: true,
    maxConvidadosPorJogo: isPro ? null : LIMITES_BASIC.maxConvidadosPorJogo,
    podeAlterarLimiteConvidados: isPro,
    maxTimes: isPro ? LIMITES_PRO.maxTimes : LIMITES_BASIC.maxTimes,
    maxSorteiosAutomaticos: isPro
      ? LIMITES_PRO.maxSorteiosAutomaticos
      : LIMITES_BASIC.maxSorteiosAutomaticos,
    permiteAjusteManualSorteio: true,
    permiteMontagemManualCompleta: isPro,
    permiteCaixaMensal: isPro,
    permiteMensalistas: isPro,
    permiteMercadoPago: isPro,
    permiteValidacaoIa: isPro,
    permitePartidasAoVivo: true,
    permiteGolPorVoz: isPro,
    permiteHistoricoPartidas: isPro,
    permiteRankingECarta: isPro,
    permiteBotWhatsapp: isPro,
    permiteMensagensBoleiras: isPro,
    permiteEditarMensagensBot: isPro,
    maxAdms: isPro ? null : LIMITES_BASIC.maxAdms,
    permiteLogs: isPro,
  };
}

/**
 * Calcula a nova data de validade após confirmação de pagamento (+30 dias corridos),
 * preservando dias restantes se o grupo renovar antes do vencimento.
 */
export function calcularNovaValidadeAssinatura(
  validadeAtualIso: string | null | undefined,
  diasConcedidos: number = CICLO_ASSINATURA_DIAS,
  agora: Date = new Date(),
): string {
  const agoraMs = agora.getTime();
  const atualMs = validadeAtualIso ? new Date(validadeAtualIso).getTime() : 0;
  const baseMs = Number.isFinite(atualMs) && atualMs > agoraMs ? atualMs : agoraMs;
  return new Date(baseMs + diasConcedidos * MS_POR_DIA).toISOString();
}
