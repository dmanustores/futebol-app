import "server-only";
import {
  calcularSituacaoPlano,
  obterPermissoesPlano,
  type PermissoesPlanoGrupo,
  type SituacaoPlanoGrupo,
} from "@/src/domain/planos";
import { getDb } from "@/src/server/db";
import { jsonErro } from "@/src/server/guards";

export interface ContextoPlanoGrupo {
  situacao: SituacaoPlanoGrupo;
  permissoes: PermissoesPlanoGrupo;
  bloqueioAtivo: boolean;
}

export function planosBloqueioEstaAtivo(): boolean {
  return process.env.PLANOS_BLOQUEIO_ATIVO !== "false";
}

/**
 * Consulta a situação vigente do plano de um grupo no banco e devolve suas permissões.
 * Quando `PLANOS_BLOQUEIO_ATIVO=false`, libera todas as permissões de PRO sem bloquear listas.
 */
export async function obterContextoPlanoGrupo(
  grupoId: string,
): Promise<ContextoPlanoGrupo | null> {
  const { data: grupo, error } = await getDb()
    .from("grupos")
    .select("plano, plano_status, trial_ate, plano_valido_ate")
    .eq("id", grupoId)
    .maybeSingle();

  if (error || !grupo) return null;

  const bloqueioAtivo = planosBloqueioEstaAtivo();
  const situacaoRaw = calcularSituacaoPlano(grupo);

  if (!bloqueioAtivo) {
    return {
      situacao: {
        ...situacaoRaw,
        listaBloqueada: false,
      },
      permissoes: obterPermissoesPlano("pro"),
      bloqueioAtivo: false,
    };
  }

  return {
    situacao: situacaoRaw,
    permissoes: obterPermissoesPlano(situacaoRaw.planoEfetivo),
    bloqueioAtivo: true,
  };
}

export function respostaPlanoRestrito(mensagem: string, codigo = "plano_restrito") {
  return jsonErro(mensagem, 403, codigo);
}

export function respostaListaBloqueadaPlano() {
  return jsonErro(
    "A assinatura do grupo venceu e ultrapassou os 3 dias de tolerância. Regularize em Gestão → Plano do Racha para liberar a lista.",
    403,
    "assinatura_bloqueada",
  );
}
