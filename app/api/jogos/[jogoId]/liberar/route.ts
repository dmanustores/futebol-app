import { avaliarPendenciasSetupGrupo } from "@/src/domain/grupo-setup";
import { extrairConfigGrupo } from "@/src/schemas/grupos";
import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import { criarAvisoENotificar } from "@/src/server/notificacoes";
import {
  obterContextoPlanoGrupo,
  respostaListaBloqueadaPlano,
} from "@/src/server/planos";

/**
 * POST /api/jogos/[jogoId]/liberar
 * Fiscal, ADM ou superadmin pode liberar a lista antes do horário agendado.
 */
export async function POST(
  _request: Request,
  context: { params: Promise<{ jogoId: string }> },
) {
  const { jogoId } = await context.params;
  const db = getDb();

  const { data: jogo, error } = await db
    .from("jogos")
    .select("id, grupo_id, status")
    .eq("id", jogoId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  const auth = await exigirPermissaoAcao(jogo.grupo_id, "lista.controle");
  if (!auth.ok) return auth.resposta;

  const ctxPlano = await obterContextoPlanoGrupo(jogo.grupo_id);
  if (ctxPlano?.situacao.listaBloqueada) {
    return respostaListaBloqueadaPlano();
  }

  const { data: grupoRow } = await db
    .from("grupos")
    .select("config")
    .eq("id", jogo.grupo_id)
    .maybeSingle();
  const configGrupo = extrairConfigGrupo(grupoRow?.config);
  const setupGrupo = avaliarPendenciasSetupGrupo(configGrupo);
  if (!setupGrupo.completo) {
    return jsonErro(
      `Complete as configurações obrigatórias do grupo antes de liberar a 1ª lista: ${setupGrupo.pendencias.map((p) => p.label).join("; ")}.`,
      409,
      "setup_incompleto",
    );
  }

  if (jogo.status === "aberto") {
    return jsonOk({ ok: true, status: "aberto", jaEstavaAberto: true });
  }

  if (jogo.status !== "agendado") {
    return jsonErro(
      "Só é possível liberar a lista de um jogo agendado.",
      409,
      "status_invalido",
    );
  }

  const agora = new Date().toISOString();
  const { error: erroUpdate } = await db
    .from("jogos")
    .update({
      status: "aberto",
      aberto_em: agora,
      aberto_por: auth.dados.usuario.id,
    })
    .eq("id", jogoId)
    .eq("status", "agendado");

  if (erroUpdate) return jsonErro("falha_banco", 500);

  await registrarLog({
    grupoId: jogo.grupo_id,
    usuarioId: auth.dados.usuario.id,
    acao: "lista_liberada_manualmente",
    entidade: "jogos",
    entidadeId: jogoId,
    antes: { status: "agendado" },
    depois: { status: "aberto" },
  });

  await criarAvisoENotificar({
    grupoId: jogo.grupo_id,
    tipo: "lista_aberta",
    texto: "⚽ A lista da partida foi liberada! Acesse o app para garantir sua vaga.",
    tituloPush: "Lista aberta!",
    urlPush: `/minha-inscricao?grupoId=${jogo.grupo_id}`,
  });

  return jsonOk({ ok: true, status: "aberto" });
}
