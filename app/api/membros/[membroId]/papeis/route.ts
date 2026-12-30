import { atualizarPapeisSchema } from "@/src/schemas/membros";
import { getDb } from "@/src/server/db";
import { exigirPermissaoGrupo, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import {
  obterContextoPlanoGrupo,
  respostaPlanoRestrito,
} from "@/src/server/planos";

/**
 * PATCH /api/membros/[membroId]/papeis
 * Somente ADM do grupo ou superadmin.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ membroId: string }> },
) {
  const { membroId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = atualizarPapeisSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  const db = getDb();
  const { data: alvo, error: erroBusca } = await db
    .from("membros")
    .select("id, grupo_id, usuario_id, papel_adm, papel_fiscal, status")
    .eq("id", membroId)
    .maybeSingle();

  if (erroBusca) return jsonErro("falha_banco", 500);
  if (!alvo) return jsonErro("membro_nao_encontrado", 404);

  // Alteração de papéis ADM/Fiscal é exclusiva de ADM do grupo ou Superadmin (nunca delegável ao Fiscal).
  const auth = await exigirPermissaoGrupo(alvo.grupo_id, "adm");
  if (!auth.ok) return auth.resposta;

  const novoAdm = parsed.data.papel_adm ?? alvo.papel_adm;
  let novoFiscal = parsed.data.papel_fiscal ?? alvo.papel_fiscal;

  // Regra de papéis: ADM já possui todas as permissões de Fiscal e não acumula os dois papéis.
  if (parsed.data.papel_adm === true) {
    novoFiscal = false;
  } else if (parsed.data.papel_fiscal === true && novoAdm) {
    return jsonErro(
      "Membros ADM já possuem permissões de Fiscal e não precisam acumular os dois papéis.",
      400,
      "adm_nao_precisa_fiscal",
    );
  } else if (
    parsed.data.papel_adm === false &&
    parsed.data.papel_fiscal === undefined &&
    alvo.papel_adm
  ) {
    // Limpa eventual dado legado em que um ADM também tinha papel_fiscal = true.
    novoFiscal = false;
  }

  // Evita que um ADM não-superadmin remova o próprio papel se for o único ADM do grupo.
  if (
    alvo.papel_adm &&
    !novoAdm &&
    alvo.usuario_id === auth.dados.usuario.id &&
    !auth.dados.usuario.is_superadmin
  ) {
    const { count } = await db
      .from("membros")
      .select("id", { count: "exact", head: true })
      .eq("grupo_id", alvo.grupo_id)
      .eq("status", "ativo")
      .eq("papel_adm", true);

    if ((count ?? 0) <= 1) {
      return jsonErro(
        "Você é o único ADM deste grupo. Promova outro membro antes de remover seu papel de ADM.",
        409,
        "ultimo_adm",
      );
    }
  }

  // No plano Basic é permitido no máximo 1 ADM ativo por grupo.
  if (!alvo.papel_adm && novoAdm) {
    const ctxPlano = await obterContextoPlanoGrupo(alvo.grupo_id);
    if (ctxPlano && ctxPlano.permissoes.maxAdms !== null) {
      const { count } = await db
        .from("membros")
        .select("id", { count: "exact", head: true })
        .eq("grupo_id", alvo.grupo_id)
        .eq("status", "ativo")
        .eq("papel_adm", true);

      if ((count ?? 0) >= ctxPlano.permissoes.maxAdms) {
        return respostaPlanoRestrito(
          `No plano Basic é permitido apenas ${ctxPlano.permissoes.maxAdms} ADM por grupo. Faça upgrade para o PRO para adicionar mais ADMs.`,
        );
      }
    }
  }

  const { error: erroUpdate } = await db
    .from("membros")
    .update({ papel_adm: novoAdm, papel_fiscal: novoFiscal })
    .eq("id", membroId);

  if (erroUpdate) return jsonErro("falha_banco", 500);

  await registrarLog({
    grupoId: alvo.grupo_id,
    usuarioId: auth.dados.usuario.id,
    acao: "papeis_atualizados",
    entidade: "membros",
    entidadeId: membroId,
    antes: { papel_adm: alvo.papel_adm, papel_fiscal: alvo.papel_fiscal },
    depois: { papel_adm: novoAdm, papel_fiscal: novoFiscal },
  });

  return jsonOk({ ok: true, papel_adm: novoAdm, papel_fiscal: novoFiscal });
}
