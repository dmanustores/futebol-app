import crypto from "node:crypto";
import { connection } from "next/server";
import {
  extrairCoresColetes,
  normalizarNomeColete,
  type CorColete,
} from "@/src/domain/coletes";
import {
  atualizarColeteSchema,
  criarColeteSchema,
  excluirColeteSchema,
} from "@/src/schemas/partidas";
import { getDb } from "@/src/server/db";
import {
  exigirPermissaoAcao,
  exigirPermissaoGrupo,
  jsonErro,
  jsonOk,
  obterPermissoesDoGrupo,
} from "@/src/server/guards";
import { ehModoJogadorSimulado } from "@/src/server/auth/sessao";
import { temPermissaoGestao } from "@/src/domain/permissoes";
import { registrarLog } from "@/src/server/logs";

function extrairConfigObjeto(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === "object" && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
}

/** GET /api/grupos/[grupoId]/coletes: lista as cores de coletes do grupo. */
export async function GET(
  _request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  await connection();
  const { grupoId } = await context.params;

  const auth = await exigirPermissaoGrupo(grupoId, "membro");
  if (!auth.ok) return auth.resposta;

  const { usuario, membro } = auth.dados;
  const permissoesGrupo = await obterPermissoesDoGrupo(grupoId);
  const ctxPerm = {
    isSuperadmin: usuario.is_superadmin,
    modoJogadorSimulado: ehModoJogadorSimulado(usuario),
    papelAdm: Boolean(membro?.papel_adm),
    papelFiscal: Boolean(membro?.papel_fiscal),
    permissoes: permissoesGrupo,
  };
  const podeGerenciar = temPermissaoGestao(ctxPerm, "col.editar");
  const podeExcluir = temPermissaoGestao(ctxPerm, "col.excluir");

  const { data: grupo, error } = await getDb()
    .from("grupos")
    .select("id, config")
    .eq("id", grupoId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!grupo) return jsonErro("Grupo não encontrado.", 404, "nao_encontrado");

  return jsonOk({
    coletes: extrairCoresColetes(grupo.config),
    permissoes: {
      podeGerenciar,
      podeExcluir,
    },
  });
}

/** POST /api/grupos/[grupoId]/coletes: inclui nova cor de colete (ADM ou FISCAL). */
export async function POST(
  request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  const { grupoId } = await context.params;
  const auth = await exigirPermissaoAcao(grupoId, "col.editar");
  if (!auth.ok) return auth.resposta;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("JSON inválido.", 400, "json_invalido");
  }

  const parsed = criarColeteSchema.safeParse(body);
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

  if (error) return jsonErro("falha_banco", 500);
  if (!grupo) return jsonErro("Grupo não encontrado.", 404, "nao_encontrado");

  const coletesAtuais = extrairCoresColetes(grupo.config);
  const nomeNorm = normalizarNomeColete(parsed.data.nome);

  if (coletesAtuais.some((c) => normalizarNomeColete(c.nome) === nomeNorm)) {
    return jsonErro(
      "Já existe um colete cadastrado com esse nome.",
      409,
      "duplicado",
    );
  }

  const novo: CorColete = {
    id: crypto.randomUUID(),
    nome: parsed.data.nome,
    cor_hex: parsed.data.cor_hex,
    ativo: parsed.data.ativo,
  };

  const proximos = [...coletesAtuais, novo];
  const novaConfig = {
    ...extrairConfigObjeto(grupo.config),
    coletes_cores: proximos,
  };

  const { error: erroUpdate } = await db
    .from("grupos")
    .update({ config: novaConfig })
    .eq("id", grupoId);

  if (erroUpdate) return jsonErro("Não foi possível salvar a cor.", 500);

  await registrarLog({
    grupoId,
    usuarioId: auth.dados.usuario.id,
    acao: "colete_adicionado",
    entidade: "grupos",
    entidadeId: grupoId,
    depois: { colete: novo },
  });

  return jsonOk({ ok: true, colete: novo, coletes: proximos }, 201);
}

/** PATCH /api/grupos/[grupoId]/coletes: altera cadastro de cor (ADM ou FISCAL). */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  const { grupoId } = await context.params;
  const auth = await exigirPermissaoAcao(grupoId, "col.editar");
  if (!auth.ok) return auth.resposta;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("JSON inválido.", 400, "json_invalido");
  }

  const parsed = atualizarColeteSchema.safeParse(body);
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

  if (error) return jsonErro("falha_banco", 500);
  if (!grupo) return jsonErro("Grupo não encontrado.", 404, "nao_encontrado");

  const coletesAtuais = extrairCoresColetes(grupo.config);
  const existente = coletesAtuais.find((c) => c.id === parsed.data.id);
  if (!existente) {
    return jsonErro("Cor não encontrada.", 404, "nao_encontrado");
  }

  const nomeNorm = normalizarNomeColete(parsed.data.nome);
  if (
    coletesAtuais.some(
      (c) => c.id !== parsed.data.id && normalizarNomeColete(c.nome) === nomeNorm,
    )
  ) {
    return jsonErro(
      "Já existe outro colete cadastrado com esse nome.",
      409,
      "duplicado",
    );
  }

  const atualizado: CorColete = {
    id: parsed.data.id,
    nome: parsed.data.nome,
    cor_hex: parsed.data.cor_hex,
    ativo: parsed.data.ativo,
  };

  const proximos = coletesAtuais.map((c) =>
    c.id === parsed.data.id ? atualizado : c,
  );
  const novaConfig = {
    ...extrairConfigObjeto(grupo.config),
    coletes_cores: proximos,
  };

  const { error: erroUpdate } = await db
    .from("grupos")
    .update({ config: novaConfig })
    .eq("id", grupoId);

  if (erroUpdate) return jsonErro("Não foi possível atualizar a cor.", 500);

  await registrarLog({
    grupoId,
    usuarioId: auth.dados.usuario.id,
    acao: "colete_atualizado",
    entidade: "grupos",
    entidadeId: grupoId,
    antes: { colete: existente },
    depois: { colete: atualizado },
  });

  return jsonOk({ ok: true, colete: atualizado, coletes: proximos });
}

/** DELETE /api/grupos/[grupoId]/coletes: exclui uma cor de colete (APENAS ADM). */
export async function DELETE(
  request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  const { grupoId } = await context.params;
  const auth = await exigirPermissaoAcao(grupoId, "col.excluir");
  if (!auth.ok) return auth.resposta;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("JSON inválido.", 400, "json_invalido");
  }

  const parsed = excluirColeteSchema.safeParse(body);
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

  if (error) return jsonErro("falha_banco", 500);
  if (!grupo) return jsonErro("Grupo não encontrado.", 404, "nao_encontrado");

  const coletesAtuais = extrairCoresColetes(grupo.config);
  const existente = coletesAtuais.find((c) => c.id === parsed.data.id);
  if (!existente) {
    return jsonErro("Cor não encontrada.", 404, "nao_encontrado");
  }

  const proximos = coletesAtuais.filter((c) => c.id !== parsed.data.id);
  const novaConfig = {
    ...extrairConfigObjeto(grupo.config),
    coletes_cores: proximos,
  };

  const { error: erroUpdate } = await db
    .from("grupos")
    .update({ config: novaConfig })
    .eq("id", grupoId);

  if (erroUpdate) return jsonErro("Não foi possível excluir a cor.", 500);

  await registrarLog({
    grupoId,
    usuarioId: auth.dados.usuario.id,
    acao: "colete_removido",
    entidade: "grupos",
    entidadeId: grupoId,
    antes: { colete: existente },
  });

  return jsonOk({ ok: true, coletes: proximos });
}
