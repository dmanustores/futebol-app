import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { after } from "next/server";
import {
  normalizarMensagemParaAssinatura,
  normalizarRotaParaAssinatura,
  sanitizarTextoTecnico,
  type NivelErroSistema,
  type OrigemErroSistema,
} from "@/src/schemas/erros-sistema";
import { resumirRelatoLocalmente } from "@/src/domain/resumo-relato";
import { sanitizarRotaFeedback } from "@/src/schemas/feedback";
import { obterUsuarioIdSessaoSilencioso } from "@/src/server/auth/sessao";
import { verificarRateLimitPersistente } from "@/src/server/auth/rate-limit-persistente";
import { getDb } from "@/src/server/db";
import { getEnv } from "@/src/server/env";
import { gerarResumoRelatoIA } from "@/src/server/resumo-ia";

export interface NovoErroSistema {
  origem: OrigemErroSistema;
  nivel?: NivelErroSistema;
  codigo?: string | null;
  mensagem: string;
  detalheTecnico?: string | null;
  rota?: string | null;
  rotasRecentes?: string[];
  metodoHttp?: string | null;
  ultimoUsuarioId?: string | null;
  ultimoGrupoId?: string | null;
  userAgent?: string | null;
  viewport?: string | null;
  pwa?: boolean | null;
}

export function gerarAssinaturaErro(params: {
  origem: OrigemErroSistema;
  codigo?: string | null;
  rota?: string | null;
  mensagem: string;
}): string {
  const base = [
    params.origem,
    (params.codigo ?? "").trim().slice(0, 80),
    normalizarRotaParaAssinatura(params.rota ?? null),
    normalizarMensagemParaAssinatura(params.mensagem),
  ].join("|");

  return createHash("sha256").update(base).digest("hex");
}

function extrairDetalhesObjetoErro(erro: unknown): {
  codigo: string | null;
  texto: string | null;
} {
  if (!erro) return { codigo: null, texto: null };

  if (erro instanceof Error) {
    const linhasStack = (erro.stack ?? "")
      .split("\n")
      .slice(0, 12)
      .join("\n");
    return {
      codigo: erro.name || null,
      texto: sanitizarTextoTecnico(linhasStack || erro.message, 3000),
    };
  }

  if (typeof erro === "object") {
    const obj = erro as Record<string, unknown>;
    const code = typeof obj.code === "string" ? obj.code : null;
    const message = typeof obj.message === "string" ? obj.message : null;
    const details = typeof obj.details === "string" ? obj.details : null;
    const hint = typeof obj.hint === "string" ? obj.hint : null;
    const partes = [
      code ? `code=${code}` : null,
      message ? `message=${message}` : null,
      details ? `details=${details}` : null,
      hint ? `hint=${hint}` : null,
    ].filter(Boolean);

    return {
      codigo: code,
      texto: sanitizarTextoTecnico(partes.join(" | "), 3000),
    };
  }

  if (typeof erro === "string") {
    return { codigo: null, texto: sanitizarTextoTecnico(erro, 3000) };
  }

  return { codigo: null, texto: null };
}

function extrairOrigemArquivoNaStack(stack?: string): string | null {
  if (!stack) return null;
  const linhas = stack.split("\n").slice(1);
  for (const linha of linhas) {
    if (
      linha.includes("guards.ts") ||
      linha.includes("radar-erros.ts") ||
      linha.includes("node:internal")
    ) {
      continue;
    }
    const matchApp = linha.match(
      /(?:app|src)[\\/][^\s):]+(?::\d+(?::\d+)?)?/i,
    );
    if (matchApp) {
      return matchApp[0].replace(/\\/g, "/").slice(0, 180);
    }
  }
  return null;
}

function extrairPathnameDeReferer(referer: string | null): string | null {
  if (!referer) return null;
  try {
    const url = new URL(referer);
    return sanitizarRotaFeedback(url.pathname);
  } catch {
    return null;
  }
}

export async function registrarErroSistema(
  dados: NovoErroSistema,
): Promise<string | null> {
  try {
    const mensagemLimpa =
      sanitizarTextoTecnico(dados.mensagem, 1000) ?? "erro_desconhecido";
    const rotaNormalizada = dados.rota
      ? normalizarRotaParaAssinatura(dados.rota)
      : null;

    const assinatura = gerarAssinaturaErro({
      origem: dados.origem,
      codigo: dados.codigo,
      rota: rotaNormalizada,
      mensagem: mensagemLimpa,
    });

    const { data, error } = await getDb().rpc("registrar_erro_sistema", {
      p_assinatura: assinatura,
      p_origem: dados.origem,
      p_nivel: dados.nivel ?? "erro",
      p_codigo: sanitizarTextoTecnico(dados.codigo, 120),
      p_mensagem: mensagemLimpa,
      p_detalhe_tecnico: sanitizarTextoTecnico(dados.detalheTecnico, 4000),
      p_rota: rotaNormalizada ? rotaNormalizada.slice(0, 200) : null,
      p_rotas_recentes: dados.rotasRecentes ?? [],
      p_metodo_http: dados.metodoHttp ?? null,
      p_ultimo_usuario_id: dados.ultimoUsuarioId ?? null,
      p_ultimo_grupo_id: dados.ultimoGrupoId ?? null,
      p_user_agent: sanitizarTextoTecnico(dados.userAgent, 300),
      p_viewport: dados.viewport ?? null,
      p_pwa: typeof dados.pwa === "boolean" ? dados.pwa : null,
    });

    if (error) {
      console.error("Falha ao registrar erro no radar:", error.code, error.message);
      return null;
    }

    const erroId = (data as string | null) ?? null;
    if (erroId) {
      const resumoLocal = resumirRelatoLocalmente(mensagemLimpa);
      await getDb()
        .from("erros_sistema")
        .update({ resumo: resumoLocal })
        .eq("id", erroId)
        .is("resumo", null);

      if (mensagemLimpa.length > 90) {
        try {
          after(async () => {
            const resumoIa = await gerarResumoRelatoIA(mensagemLimpa);
            if (resumoIa && resumoIa !== resumoLocal) {
              await getDb()
                .from("erros_sistema")
                .update({ resumo: resumoIa })
                .eq("id", erroId);
            }
          });
        } catch {
          // Fora de contexto HTTP (ex.: scripts/testes), mantém resumo local
        }
      }

      if ((dados.nivel ?? "erro") === "erro") {
        try {
          after(async () => {
            await dispararAlertaErroCritico({
              assinatura,
              origem: dados.origem,
              codigo: dados.codigo ?? null,
              rota: rotaNormalizada,
              resumo: resumoLocal,
            });
          });
        } catch {
          // Fora de contexto HTTP, ignora agendamento
        }
      }
    }

    return erroId;
  } catch (err) {
    console.error("Exceção ao gravar no radar de erros:", err);
    return null;
  }
}

async function dispararAlertaErroCritico(params: {
  assinatura: string;
  origem: OrigemErroSistema;
  codigo: string | null;
  rota: string | null;
  resumo: string;
}): Promise<void> {
  try {
    // Cooldown de 5 minutos por assinatura para evitar enxurrada de alertas repetidos
    const cooldown = await verificarRateLimitPersistente({
      chave: `alerta-erro:${params.assinatura}`,
      maxRequisicoes: 1,
      janelaMs: 5 * 60 * 1000,
    });
    if (!cooldown.permitido) return;

    const titulo = `🚨 Erro ${params.codigo || params.origem} — Peneira FC`;
    const corpo = `${params.rota ? `[${params.rota}] ` : ""}${params.resumo}`.slice(0, 180);

    const { notificarSuperadminsPush } = await import("@/src/server/notificacoes");
    await notificarSuperadminsPush({
      title: titulo,
      body: corpo,
      url: "/superadmin",
    });

    const env = getEnv();
    const webhookUrl = env.ALERTA_ERRO_WEBHOOK_URL;
    if (webhookUrl) {
      await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(4000),
        body: JSON.stringify({
          text: `${titulo}\n${corpo}`,
          origem: params.origem,
          codigo: params.codigo,
          rota: params.rota,
          resumo: params.resumo,
        }),
      }).catch(() => {});
    }

    const numeroWhats = env.ALERTA_ERRO_WHATSAPP_NUMERO;
    if (numeroWhats) {
      const { botWhatsappEstaConfigurado, enviarMensagemPrivadaBotWhatsapp } =
        await import("@/src/server/whatsapp-bot");
      if (botWhatsappEstaConfigurado()) {
        const { data: sessaoBot } = await getDb()
          .from("whatsapp_bot_sessoes")
          .select("instancia")
          .limit(1)
          .maybeSingle();
        const instancia = (sessaoBot?.instancia as string | undefined) || "default";
        await enviarMensagemPrivadaBotWhatsapp({
          instancia,
          telefone: numeroWhats,
          texto: `${titulo}\n${corpo}`,
        }).catch(() => {});
      }
    }
  } catch {
    // Nunca propaga falha de alerta
  }
}

/**
 * Registra automaticamente qualquer resposta 5xx emitida por `jsonErro`
 * após o envio da resposta (`after()`), sem bloquear o usuário.
 */
export function agendarRegistroErroApi(params: {
  erro: string;
  codigo?: string;
  detalhe?: unknown;
  stack?: string;
}): void {
  const arquivoOrigem = extrairOrigemArquivoNaStack(params.stack);
  const detalheObj = extrairDetalhesObjetoErro(params.detalhe);
  const stackResumida = params.stack
    ? sanitizarTextoTecnico(
        params.stack
          .split("\n")
          .filter((l) => !l.includes("guards.ts") && !l.includes("radar-erros.ts"))
          .slice(0, 8)
          .join("\n"),
        2500,
      )
    : null;

  const tarefa = async () => {
    let userAgent: string | null = null;
    let rotaTela: string | null = null;

    try {
      const hdrs = await headers();
      userAgent = hdrs.get("user-agent")?.trim().slice(0, 300) ?? null;
      rotaTela = extrairPathnameDeReferer(hdrs.get("referer"));
    } catch {
      // headers indisponível fora de requisição HTTP
    }

    const usuarioId = await obterUsuarioIdSessaoSilencioso();
    const codigoFinal = detalheObj.codigo ?? params.codigo ?? "500";
    const rotaFinal = arquivoOrigem
      ? `/${arquivoOrigem.replace(/^\/+/, "")}`
      : rotaTela;

    const partesDetalhe = [
      arquivoOrigem ? `Origem: ${arquivoOrigem}` : null,
      rotaTela ? `Tela referer: ${rotaTela}` : null,
      detalheObj.texto ? `Banco/Erro: ${detalheObj.texto}` : null,
      stackResumida ? `Stack:\n${stackResumida}` : null,
    ].filter(Boolean);

    await registrarErroSistema({
      origem: "api_500",
      nivel: "erro",
      codigo: codigoFinal,
      mensagem: params.erro,
      detalheTecnico: partesDetalhe.join("\n"),
      rota: rotaFinal,
      ultimoUsuarioId: usuarioId,
      userAgent,
    });
  };

  try {
    after(tarefa);
  } catch {
    void tarefa();
  }
}

/**
 * Registra no Radar de Erros falhas de validação/envio de comprovante Pix (4xx/503)
 * após o envio da resposta (`after()`), permitindo ao Superadmin diagnosticar
 * por que um jogador não conseguiu concluir o pagamento.
 */
export function agendarRegistroFalhaPagamentoPix(params: {
  etapa: "analisar" | "url-upload" | "registrar";
  statusHttp: number;
  codigo: string;
  mensagem: string;
  rota: string;
  usuarioId?: string | null;
  grupoId?: string | null;
  inscricaoId?: string | null;
  jogador?: string | null;
  detalhes?: Record<string, string | number | boolean | null | undefined>;
}): void {
  const tarefa = async () => {
    let userAgent: string | null = null;
    try {
      const hdrs = await headers();
      userAgent = hdrs.get("user-agent")?.trim().slice(0, 300) ?? null;
    } catch {
      // headers indisponível fora de requisição HTTP
    }

    const linhasDetalhe: string[] = [
      `Etapa: ${params.etapa} (HTTP ${params.statusHttp})`,
      params.jogador ? `Jogador: ${params.jogador}` : "",
      params.inscricaoId ? `Inscrição: ${params.inscricaoId}` : "",
    ].filter(Boolean);

    if (params.detalhes) {
      for (const [chave, valor] of Object.entries(params.detalhes)) {
        if (valor === undefined || valor === null || valor === "") continue;
        linhasDetalhe.push(`${chave}: ${String(valor)}`);
      }
    }

    await registrarErroSistema({
      origem: "pagamento_pix",
      nivel: "erro",
      codigo: params.codigo,
      mensagem: params.mensagem,
      detalheTecnico: linhasDetalhe.join("\n"),
      rota: params.rota,
      metodoHttp: "POST",
      ultimoUsuarioId: params.usuarioId ?? null,
      ultimoGrupoId: params.grupoId ?? null,
      userAgent,
    });
  };

  try {
    after(tarefa);
  } catch {
    void tarefa();
  }
}
