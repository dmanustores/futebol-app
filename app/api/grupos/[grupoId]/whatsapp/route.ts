import { connection } from "next/server";
import { z } from "zod";
import {
  BOT_MENSAGENS_BOLEIRAS,
  planoPermiteBotWhatsapp,
  planoPermiteEditarMensagensBot,
  planoUsaMensagensBoleiras,
  sortearVarianteSemRepetir,
} from "@/src/domain/mensagens-catalogo";
import {
  extrairConfigGrupo,
  renderizarMensagemWhatsapp,
  WHATSAPP_MENSAGENS_PADRAO,
} from "@/src/schemas/grupos";
import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import {
  montarTextoWhatsappComLink,
  obterBaseUrlRequisicao,
} from "@/src/server/notificacoes";
import {
  botWhatsappEstaConfigurado,
  desconectarBotWhatsapp,
  enviarMensagemGrupoBotWhatsapp,
  listarGruposBotWhatsapp,
  obterStatusBotWhatsapp,
  reconectarBotWhatsapp,
} from "@/src/server/whatsapp-bot";

const acaoBotSchema = z.object({
  acao: z.enum(["testar", "reconectar", "desconectar"]).default("testar"),
  grupoJid: z
    .string()
    .trim()
    .regex(/^[0-9-]+@g\.us$/, "ID do grupo WhatsApp inválido.")
    .optional(),
  textoTeste: z.string().trim().max(500).optional(),
});

/**
 * GET /api/grupos/[grupoId]/whatsapp:
 * Retorna status da conexão Baileys, QR Code (se aguardando leitura) e lista de grupos (se conectado).
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  await connection();
  const { grupoId } = await context.params;

  const auth = await exigirPermissaoAcao(grupoId, "cfg.bot");
  if (!auth.ok) return auth.resposta;

  if (!botWhatsappEstaConfigurado()) {
    return jsonOk({
      servidorConfigurado: false,
      status: null,
      grupos: [],
    });
  }

  const url = new URL(request.url);
  const incluirGrupos = url.searchParams.get("grupos") === "1";

  const statusRes = await obterStatusBotWhatsapp(grupoId);
  if (!statusRes.ok) {
    return jsonOk({
      servidorConfigurado: true,
      botDisponivel: false,
      erroBot: statusRes.erro,
      status: null,
      grupos: [],
    });
  }

  let grupos: Array<{ id: string; subject: string; size?: number }> = [];
  if (incluirGrupos && statusRes.dados.conectado) {
    const gruposRes = await listarGruposBotWhatsapp(grupoId);
    if (gruposRes.ok) {
      grupos = gruposRes.grupos;
    }
  }

  return jsonOk({
    servidorConfigurado: true,
    botDisponivel: true,
    status: statusRes.dados,
    grupos,
  });
}

/**
 * POST /api/grupos/[grupoId]/whatsapp:
 * Executa ações do bot (testar envio no grupo, reconectar/gerar QR ou desconectar).
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  const { grupoId } = await context.params;
  const auth = await exigirPermissaoAcao(grupoId, "cfg.bot");
  if (!auth.ok) return auth.resposta;

  if (!botWhatsappEstaConfigurado()) {
    return jsonErro(
      "Bot de WhatsApp não configurado no servidor (WHATSAPP_BOT_URL e WHATSAPP_BOT_SECRET).",
      400,
      "bot_nao_configurado",
    );
  }

  let body: unknown = {};
  try {
    const raw = await request.text();
    if (raw.trim()) body = JSON.parse(raw);
  } catch {
    return jsonErro("JSON inválido.", 400, "json_invalido");
  }

  const parsed = acaoBotSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "Dados inválidos.",
      400,
      "validacao",
    );
  }

  if (parsed.data.acao === "desconectar") {
    const res = await desconectarBotWhatsapp(grupoId);
    if (!res.ok) return jsonErro(res.erro, 502, "falha_bot");
    return jsonOk({ ok: true, status: res.dados });
  }

  const { data: grupo } = await getDb()
    .from("grupos")
    .select("nome, config")
    .eq("id", grupoId)
    .maybeSingle();

  if (!grupo) return jsonErro("Grupo não encontrado.", 404, "nao_encontrado");

  const config = extrairConfigGrupo(grupo.config);
  const plano = config.plano ?? "pro";
  if (!planoPermiteBotWhatsapp(plano)) {
    return jsonErro(
      "O Bot de WhatsApp está disponível a partir do plano Basic.",
      403,
      "plano_sem_bot",
    );
  }

  if (parsed.data.acao === "reconectar") {
    const res = await reconectarBotWhatsapp(grupoId);
    if (!res.ok) return jsonErro(res.erro, 502, "falha_bot");
    return jsonOk({ ok: true, status: res.dados });
  }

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

  let templateTeste: string;
  if (planoPermiteEditarMensagensBot(plano)) {
    const variantesTeste = config.whatsapp_mensagens_variantes?.teste;
    if (parsed.data.textoTeste) {
      templateTeste = parsed.data.textoTeste;
    } else if (variantesTeste && variantesTeste.length > 0) {
      templateTeste = sortearVarianteSemRepetir(variantesTeste);
    } else {
      templateTeste = sortearVarianteSemRepetir(BOT_MENSAGENS_BOLEIRAS.teste);
    }
  } else if (planoUsaMensagensBoleiras(plano)) {
    templateTeste = sortearVarianteSemRepetir(BOT_MENSAGENS_BOLEIRAS.teste);
  } else {
    templateTeste = WHATSAPP_MENSAGENS_PADRAO.teste;
  }

  const texto = montarTextoWhatsappComLink(
    renderizarMensagemWhatsapp(templateTeste, { grupo: grupo.nome }),
    urlLista,
  );

  const envio = await enviarMensagemGrupoBotWhatsapp({
    instancia: grupoId,
    grupoJid: jid,
    texto,
  });

  if (!envio.ok) {
    return jsonErro(envio.erro, 502, "falha_envio_whatsapp");
  }

  return jsonOk({ ok: true });
}
