import { z } from "zod";
import {
  extrairConfigGrupo,
  resolverLocalEfetivoJogo,
} from "@/src/schemas/grupos";
import { getDb } from "@/src/server/db";
import {
  exigirSessao,
  jsonErro,
  jsonOk,
  obterMembroDoGrupo,
  obterPermissoesDoGrupo,
  verificarPermissaoAcaoMembro,
} from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

const bodySchema = z.discriminatedUnion("modo", [
  z.object({ modo: z.literal("padrao") }),
  z.object({
    modo: z.literal("salvo"),
    local_id: z.string().trim().min(1).max(64),
  }),
  z.object({
    modo: z.literal("personalizado"),
    local_nome: z
      .string()
      .trim()
      .min(2, "Informe o nome do local (mínimo 2 caracteres).")
      .max(160),
    local_url: z.string().trim().max(500).optional().default(""),
    local_lat: z.number().min(-90).max(90).nullable().optional().default(null),
    local_lng: z
      .number()
      .min(-180)
      .max(180)
      .nullable()
      .optional()
      .default(null),
  }),
]);

/**
 * PATCH /api/jogos/[jogoId]/local
 * Altera o local apenas desta rodada (jogo específico), mantendo o local padrão do grupo intacto
 * para as próximas semanas.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ jogoId: string }> },
) {
  const { jogoId } = await context.params;
  const db = getDb();

  const [jogoRes, sessaoRes] = await Promise.all([
    db
      .from("jogos")
      .select("id, grupo_id, status, grupos!inner(config)")
      .eq("id", jogoId)
      .maybeSingle(),
    exigirSessao(),
  ]);

  if (!sessaoRes.ok) return sessaoRes.resposta;
  const { data: jogo, error: erroJogo } = jogoRes;
  if (erroJogo) return jsonErro("falha_banco", 500, undefined, erroJogo);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  if (jogo.status === "cancelado" || jogo.status === "encerrado") {
    return jsonErro(
      "Não é possível alterar o local de uma rodada encerrada ou cancelada.",
      409,
      "jogo_indisponivel",
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonErro("JSON inválido.", 400, "json_invalido");
  }

  const parsed = bodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "Dados inválidos.",
      400,
      "validacao",
    );
  }

  const [membroEncontrado, permissoesGrupo] = await Promise.all([
    obterMembroDoGrupo(jogo.grupo_id, sessaoRes.dados.id),
    obterPermissoesDoGrupo(jogo.grupo_id),
  ]);

  const authCfg = verificarPermissaoAcaoMembro(
    sessaoRes.dados,
    membroEncontrado,
    permissoesGrupo,
    "cfg.grupo",
  );
  const authLista = authCfg.ok
    ? authCfg
    : verificarPermissaoAcaoMembro(
        sessaoRes.dados,
        membroEncontrado,
        permissoesGrupo,
        "lista.controle",
      );
  if (!authLista.ok) return authLista.resposta;

  const grupoRel = jogo.grupos
    ? Array.isArray(jogo.grupos)
      ? jogo.grupos[0]
      : jogo.grupos
    : null;
  const configGrupo = extrairConfigGrupo(grupoRel?.config);

  let updatePayload: {
    local_override_nome: string | null;
    local_override_url: string | null;
    local_override_lat: number | null;
    local_override_lng: number | null;
  };

  if (parsed.data.modo === "padrao") {
    updatePayload = {
      local_override_nome: null,
      local_override_url: null,
      local_override_lat: null,
      local_override_lng: null,
    };
  } else if (parsed.data.modo === "salvo") {
    const alvoId = parsed.data.local_id;
    const salvo = (configGrupo.locais_salvos ?? []).find(
      (l) => l.id === alvoId,
    );
    if (!salvo) {
      return jsonErro(
        "Local salvo não encontrado nas configurações do grupo.",
        404,
        "local_nao_encontrado",
      );
    }
    updatePayload = {
      local_override_nome: salvo.nome,
      local_override_url: salvo.url || null,
      local_override_lat: salvo.lat ?? null,
      local_override_lng: salvo.lng ?? null,
    };
  } else {
    const urlLimpa = parsed.data.local_url.trim();
    if (urlLimpa && !/^https?:\/\//i.test(urlLimpa)) {
      return jsonErro(
        "Informe uma URL válida iniciando com http:// ou https://.",
        400,
        "url_invalida",
      );
    }
    updatePayload = {
      local_override_nome: parsed.data.local_nome,
      local_override_url: urlLimpa || null,
      local_override_lat: parsed.data.local_lat ?? null,
      local_override_lng: parsed.data.local_lng ?? null,
    };
  }

  const { error: erroUpdate } = await db
    .from("jogos")
    .update(updatePayload)
    .eq("id", jogo.id);

  if (erroUpdate) {
    return jsonErro("falha_banco", 500, undefined, erroUpdate);
  }

  const localEfetivo = resolverLocalEfetivoJogo(configGrupo, updatePayload);

  await registrarLog({
    grupoId: jogo.grupo_id,
    usuarioId: sessaoRes.dados.id,
    acao: "local_jogo_alterado",
    entidade: "jogo",
    entidadeId: jogo.id,
    depois: {
      modo: parsed.data.modo,
      local_nome: localEfetivo.local_nome,
      eh_override: localEfetivo.ehOverride,
    },
  });

  return jsonOk({ local: localEfetivo });
}
