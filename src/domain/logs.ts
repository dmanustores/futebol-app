const ACOES_SISTEMA_OU_SUPERADMIN = new Set<string>([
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
]);

const ENTIDADES_SISTEMA_OU_SUPERADMIN = new Set<string>([
  "erros_sistema",
  "feedbacks",
  "comunicados",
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
