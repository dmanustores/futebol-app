import { connection } from "next/server";
import { z } from "zod";
import {
  aplicarCascataHierarquia,
  criarPermissoesPadrao,
  resolverPermissoesGrupo,
  type PapelEditorPermissoes,
} from "@/src/domain/permissoes";
import { ehModoJogadorSimulado } from "@/src/server/auth/sessao";
import { getDb } from "@/src/server/db";
import { exigirPermissaoGrupo, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

const mapaBoolSchema = z.record(z.string(), z.boolean()).optional();

const atualizarPermissoesSchema = z.object({
  restaurarPadrao: z.boolean().optional(),
  adm: mapaBoolSchema,
  fiscal: mapaBoolSchema,
  jogador: mapaBoolSchema,
});

function resolverPapelEditor(
  isSuperadmin: boolean,
  modoJogador: boolean,
  papelAdm: boolean,
  papelFiscal: boolean,
): PapelEditorPermissoes | null {
  if (modoJogador) return null;
  if (isSuperadmin) return "superadmin";
  if (papelAdm) return "adm";
  if (papelFiscal) return "fiscal";
  return null;
}

/** GET /api/grupos/[grupoId]/permissoes */
export async function GET(
  _request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  try {
    await connection();
  const { grupoId } = await context.params;

  const auth = await exigirPermissaoGrupo(grupoId, "membro");
  if (!auth.ok) return auth.resposta;

  const { usuario, membro } = auth.dados;
  const papelEditor = resolverPapelEditor(
    usuario.is_superadmin,
    ehModoJogadorSimulado(usuario),
    Boolean(membro?.papel_adm),
    Boolean(membro?.papel_fiscal),
  );

  const { data: grupo, error } = await getDb()
    .from("grupos")
    .select("id, config")
    .eq("id", grupoId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500, undefined, error);
  if (!grupo) return jsonErro("Grupo não encontrado.", 404, "nao_encontrado");

  const configObj =
    grupo.config && typeof grupo.config === "object" && !Array.isArray(grupo.config)
      ? (grupo.config as Record<string, unknown>)
      : {};
  const permissoes = resolverPermissoesGrupo(configObj.permissoes);

  const podeEditarAdm = papelEditor === "superadmin";
  const podeEditarFiscal = papelEditor === "superadmin" || papelEditor === "adm";
  const podeEditarJogador =
    papelEditor === "superadmin" ||
    (papelEditor === "adm" && permissoes.adm["cfg.editar_jogador"]) ||
    (papelEditor === "fiscal" &&
      permissoes.adm["cfg.editar_jogador"] &&
      permissoes.fiscal["cfg.editar_jogador"]);

  return jsonOk({
    permissoes,
    papelEditor,
    podeEditarAdm,
    podeEditarFiscal,
    podeEditarJogador,
  });
  } catch (err) {
    return jsonErro("erro_interno", 500, "erro_interno", err);
  }
}

/** PATCH /api/grupos/[grupoId]/permissoes */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  try {
  const { grupoId } = await context.params;
  const auth = await exigirPermissaoGrupo(grupoId, "fiscal");
  if (!auth.ok) return auth.resposta;

  const { usuario, membro } = auth.dados;
  const papelEditor = resolverPapelEditor(
    usuario.is_superadmin,
    ehModoJogadorSimulado(usuario),
    Boolean(membro?.papel_adm),
    Boolean(membro?.papel_fiscal),
  );
  if (!papelEditor) {
    return jsonErro("sem_permissao", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("JSON inválido.", 400, "json_invalido");
  }

  const parsed = atualizarPermissoesSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "Dados inválidos.",
      400,
      "validacao",
    );
  }

  const db = getDb();
  const { data: grupo, error } = await db
    .from("grupos")
    .select("id, config")
    .eq("id", grupoId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500, undefined, error);
  if (!grupo) return jsonErro("Grupo não encontrado.", 404, "nao_encontrado");

  const configAtual =
    grupo.config && typeof grupo.config === "object" && !Array.isArray(grupo.config)
      ? (grupo.config as Record<string, unknown>)
      : {};
  const atual = resolverPermissoesGrupo(configAtual.permissoes);

  if (
    papelEditor === "fiscal" &&
    !(atual.adm["cfg.editar_jogador"] && atual.fiscal["cfg.editar_jogador"])
  ) {
    return jsonErro("sem_permissao", 403);
  }

  let proximas = atual;
  if (parsed.data.restaurarPadrao) {
    const padrao = criarPermissoesPadrao();
    proximas = aplicarCascataHierarquia(atual, padrao, papelEditor);
  } else {
    proximas = aplicarCascataHierarquia(
      atual,
      {
        adm: parsed.data.adm as Record<string, boolean> | undefined,
        fiscal: parsed.data.fiscal as Record<string, boolean> | undefined,
        jogador: parsed.data.jogador as Record<string, boolean> | undefined,
      },
      papelEditor,
    );
  }

  const { error: erroUpdate } = await db
    .from("grupos")
    .update({
      config: {
        ...configAtual,
        permissoes: proximas,
      },
    })
    .eq("id", grupoId);

  if (erroUpdate) return jsonErro("falha_banco", 500, undefined, erroUpdate);

  await registrarLog({
    grupoId,
    usuarioId: usuario.id,
    acao: "permissoes_grupo_atualizadas",
    entidade: "grupos",
    entidadeId: grupoId,
    antes: atual as unknown as Record<string, unknown>,
    depois: proximas as unknown as Record<string, unknown>,
  });

  return jsonOk({ permissoes: proximas });
  } catch (err) {
    return jsonErro("erro_interno", 500, "erro_interno", err);
  }
}
