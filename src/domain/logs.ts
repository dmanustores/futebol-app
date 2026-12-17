export type CategoriaLog = "usuario" | "adm" | "sistema";

export const ACOES_SISTEMA_OU_SUPERADMIN = new Set<string>([
  "erro_sistema_atualizado",
  "feedback_atualizado",
  "plano_grupo_alterado",
  "grupo_criado",
  "comunicado_novidade_publicado",
  "comunicado_novidade_ativado",
  "comunicado_novidade_desativado",
  "conta_anonimizada_lgpd",
  "dados_usuario_atualizados_superadmin",
  "nome_usuario_atualizado_superadmin",
  "senha_temporaria_gerada_superadmin",
  "partida_reaberta",
  "retencao_90_dias_executada",
  "comprovante_limpo_quarta",
  "lista_aberta_automaticamente",
  "lista_fechada_automatico",
  "advertencia_aplicada_automaticamente",
  "inscricao_rebaixada_nao_pago",
  "suplente_promovido",
  "sorteio_desatualizado",
]);

const ENTIDADES_SISTEMA_OU_SUPERADMIN = new Set<string>([
  "erros_sistema",
  "feedbacks",
  "comunicados",
]);

const ACOES_USUARIO = new Set<string>([
  "cadastro_solicitado",
  "termo_lgpd_aceito",
  "apelido_atualizado",
  "posicao_atualizada",
  "nome_usuario_atualizado",
  "perfil_ranking_atualizado",
  "dados_exportados_lgpd",
  "conta_auto_excluida_lgpd",
  "LGPD Art. 18, II e V",
  "comprovante_enviado",
  "pix_analise_ok",
  "pix_analise_erro",
  "convidado_inscrito",
  "inscricao_cancelada",
  "inscricao_confirmada",
  "inscricao_criada",
  "forma_pagamento_atualizada",
]);

/**
 * Identifica se um registro de log pertence a ações de sistema ou ajustes
 * exclusivos de Superadmin (separados dos logs operacionais/de jogador do grupo).
 */
export function ehLogSistemaOuSuperadmin(log: {
  acao: string;
  entidade?: string | null;
}): boolean {
  if (ACOES_SISTEMA_OU_SUPERADMIN.has(log.acao)) return true;
  if (log.acao.endsWith("_superadmin")) return true;
  if (log.entidade && ENTIDADES_SISTEMA_OU_SUPERADMIN.has(log.entidade)) {
    return true;
  }
  return false;
}

/**
 * Classifica um registro de auditoria entre ações de usuários/jogadores,
 * gestão (ADM/Fiscal) e sistema/Superadmin.
 */
export function classificarCategoriaLog(log: {
  acao: string;
  entidade?: string | null;
}): CategoriaLog {
  if (ehLogSistemaOuSuperadmin(log)) return "sistema";
  if (
    ACOES_USUARIO.has(log.acao) ||
    log.entidade === "pagamentos_pix_fluxo" ||
    (log.acao.startsWith("inscricao_") &&
      log.acao !== "inscricao_rebaixada_nao_pago") ||
    (log.acao.startsWith("comprovante_") &&
      log.acao !== "comprovante_limpo_quarta")
  ) {
    return "usuario";
  }
  return "adm";
}
