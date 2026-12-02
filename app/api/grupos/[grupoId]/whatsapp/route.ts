import { connection } from "next/server";
import { z } from "zod";
import { extrairConfigGrupo } from "@/src/schemas/grupos";
import { getDb } from "@/src/server/db";
import { exigirPermissaoGrupo, jsonErro, jsonOk } from "@/src/server/guards";
import {
  montarTextoWhatsappComLink,
  obterBaseUrlRequisicao,
} from "@/src/server/notificacoes";
import {
  enviarMensagemGrupoWhatsapp,
  evolutionEstaConfigurada,
  listarGruposWhatsapp,
} from "@/src/server/whatsapp";

const testeEnvioSchema = z.object({
  grupoJid: z
    .string()
    .trim()
    .regex(/^[0-9-]+@g\.us$/, "ID do grupo WhatsApp inválido.")
    .optional(),
});

/**
 * GET /api/grupos/[grupoId]/whatsapp:
 * Lista os grupos do WhatsApp conectados na Evolution API (somente ADM/Superadmin).
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  await connection();
  const { grupoId } = await context.params;

  const auth = await exigirPermissaoGrupo(grupoId, "adm");
  if (!auth.ok) return auth.resposta;

  if (!evolutionEstaConfigurada()) {
    return jsonErro(
      "Evolution API não configurada no servidor. Defina EVOLUTION_API_URL, EVOLUTION_API_KEY e EVOLUTION_INSTANCE.",
      400,
      "evolution_nao_configurada",
    );
  }

  const res = await listarGruposWhatsapp();
  if (!res.ok) {
    return jsonErro(res.erro, 502, "falha_evolution");
  }

  return jsonOk({ grupos: res.grupos });
}

/**
 * POST /api/grupos/[grupoId]/whatsapp:
 * Envia uma mensagem de teste para o grupo do WhatsApp configurado (somente ADM/Superadmin).
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  const { grupoId } = await context.params;
  const auth = await exigirPermissaoGrupo(grupoId, "adm");
  if (!auth.ok) return auth.resposta;

  if (!evolutionEstaConfigurada()) {
    return jsonErro(
      "Evolution API não configurada no servidor.",
      400,
      "evolution_nao_configurada",
    );
  }

  let body: unknown = {};
  try {
    const raw = await request.text();
    if (raw.trim()) body = JSON.parse(raw);
  } catch {
    return jsonErro("JSON inválido.", 400, "json_invalido");
  }

  const parsed = testeEnvioSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "Dados inválidos.",
      400,
      "validacao",
    );
  }

  const { data: grupo } = await getDb()
    .from("grupos")
    .select("nome, config")
    .eq("id", grupoId)
    .maybeSingle();

  if (!grupo) return jsonErro("Grupo não encontrado.", 404, "nao_encontrado");

  const config = extrairConfigGrupo(grupo.config);
  const jid = parsed.data.grupoJid || config.whatsapp_grupo_jid || "";

  if (!jid) {
    return jsonErro(
      "Informe ou selecione o grupo do WhatsApp antes de testar o envio.",
      400,
      "jid_ausente",
    );
  }

  const baseUrl = obterBaseUrlRequisicao(request);
  const urlLista = baseUrl
    ? `${baseUrl}/lista?grupoId=${encodeURIComponent(grupoId)}`
    : undefined;

  const texto = montarTextoWhatsappComLink(
    `🤖 Teste do bot ${grupo.nome}!\nOs avisos automáticos do racha estão conectados a este grupo.`,
    urlLista,
  );

  const envio = await enviarMensagemGrupoWhatsapp({
    grupoJid: jid,
    texto,
  });

  if (!envio.ok) {
    return jsonErro(envio.erro, 502, "falha_envio_whatsapp");
  }

  return jsonOk({ ok: true });
}
