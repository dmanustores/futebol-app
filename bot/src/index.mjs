import http from "node:http";
import { createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { criarGerenciadorWhatsapp } from "./whatsapp.mjs";

const PORT = Number(process.env.PORT || 3001);
const SUPABASE_URL = process.env.SUPABASE_URL?.trim();
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const BOT_SECRET = process.env.BOT_SECRET?.trim();
const APP_URL =
  process.env.APP_URL?.trim() || "https://peneira-fc.app.br";

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error(
    "[bot] Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY nas variáveis de ambiente.",
  );
  process.exit(1);
}

if (!BOT_SECRET || BOT_SECRET.length < 16) {
  console.error(
    "[bot] Defina BOT_SECRET com pelo menos 16 caracteres nas variáveis de ambiente.",
  );
  process.exit(1);
}

// Evita que falhas internas transitórias do Baileys (ex.: bad-request em sendRetryRequest)
// derrubem o processo inteiro no Node 22 e causem 502 no Render.
process.on("unhandledRejection", (reason) => {
  const msg = reason instanceof Error ? reason.message : String(reason);
  console.error("[bot] Rejeição não tratada capturada (processo mantido):", msg);
});

process.on("uncaughtException", (err) => {
  console.error("[bot] Exceção não capturada (processo mantido):", err?.message || err);
});

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

/** Mapa de instâncias independentes por grupoId: Map<string, ReturnType<typeof criarGerenciadorWhatsapp>> */
const instancias = new Map();
let promessaRestauracao = Promise.resolve();

function normalizarInstancia(valor) {
  const limpo = String(valor || "")
    .trim()
    .slice(0, 80);
  if (!limpo || !/^[a-zA-Z0-9_-]+$/.test(limpo)) {
    throw new Error("Identificador de instância (grupo) inválido.");
  }
  return limpo;
}

function obterOuCriarInstancia(instanciaId) {
  let ger = instancias.get(instanciaId);
  if (!ger) {
    ger = criarGerenciadorWhatsapp({
      supabase,
      instancia: instanciaId,
      appUrl: APP_URL,
    });
    instancias.set(instanciaId, ger);
  }
  return ger;
}

async function restaurarInstanciasSalvas() {
  try {
    const { data, error } = await supabase
      .from("whatsapp_bot_sessoes")
      .select("instancia")
      .eq("chave", "creds");

    if (error) {
      console.error("[bot] Falha ao listar sessões salvas:", error.message);
      return;
    }

    const ids = Array.from(new Set((data ?? []).map((r) => r.instancia)));
    if (ids.length === 0) {
      console.log("[bot] Nenhuma sessão salva ainda. Aguardando primeiro QR Code.");
      return;
    }

    console.log(`[bot] Restaurando ${ids.length} instância(s) salva(s)...`);
    for (const id of ids) {
      const ger = obterOuCriarInstancia(id);
      void ger.iniciar();
    }
  } catch (err) {
    console.error("[bot] Erro ao restaurar instâncias:", err);
  }
}

function responderJson(res, status, dados) {
  const body = JSON.stringify(dados);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function tokensIguais(a, b) {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

function autenticado(req) {
  const authHeader = req.headers.authorization || "";
  const secretHeader = req.headers["x-bot-secret"] || "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : String(secretHeader).trim();
  return token.length > 0 && tokensIguais(token, BOT_SECRET);
}

function lerJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 100_000) {
        reject(new Error("Payload muito grande."));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("JSON inválido."));
      }
    });
    req.on("error", reject);
  });
}

async function obterInstanciaComRestauracaoSobDemanda(instanciaId) {
  await promessaRestauracao;
  let ger = instancias.get(instanciaId);
  if (ger) return ger;

  const { data } = await supabase
    .from("whatsapp_bot_sessoes")
    .select("instancia")
    .eq("instancia", instanciaId)
    .eq("chave", "creds")
    .maybeSingle();

  if (data?.instancia) {
    ger = obterOuCriarInstancia(instanciaId);
    void ger.iniciar();
    return ger;
  }
  return null;
}

const server = http.createServer(async (req, res) => {
  let url;
  try {
    url = new URL(req.url || "/", "http://localhost");
  } catch {
    return responderJson(res, 400, { erro: "requisicao_invalida" });
  }
  const path = url.pathname;
  const method = req.method || "GET";

  // Healthcheck público para Render / cron-job.org (não expõe dados sensíveis)
  if ((method === "GET" || method === "HEAD") && (path === "/" || path === "/health")) {
    if (method === "HEAD") {
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end();
      return;
    }
    let conectadas = 0;
    for (const ger of instancias.values()) {
      if (ger.obterStatus().conectado) conectadas += 1;
    }
    return responderJson(res, 200, {
      ok: true,
      instanciasAtivas: instancias.size,
      conectadas,
    });
  }

  if (!autenticado(req)) {
    return responderJson(res, 401, { erro: "nao_autorizado" });
  }

  try {
    if (method === "GET" && path === "/status") {
      await promessaRestauracao;
      const instanciaId = normalizarInstancia(url.searchParams.get("instancia"));
      const ger = instancias.get(instanciaId);
      if (!ger) {
        return responderJson(res, 200, {
          status: "desconectado",
          conectado: false,
          numeroConectado: null,
          nomeConectado: null,
          qrDataUrl: null,
          ultimoErro: null,
        });
      }
      return responderJson(res, 200, ger.obterStatus());
    }

    if (method === "GET" && path === "/grupos") {
      const instanciaId = normalizarInstancia(url.searchParams.get("instancia"));
      const ger = await obterInstanciaComRestauracaoSobDemanda(instanciaId);
      if (!ger) {
        return responderJson(res, 400, {
          erro: "Este grupo ainda não conectou um número de WhatsApp.",
        });
      }
      const grupos = await ger.listarGrupos();
      return responderJson(res, 200, { grupos });
    }

    if (method === "POST" && path === "/enviar-grupo") {
      const body = await lerJsonBody(req);
      const instanciaId = normalizarInstancia(body.instancia);
      const ger = await obterInstanciaComRestauracaoSobDemanda(instanciaId);
      if (!ger) {
        return responderJson(res, 400, {
          erro: "Este grupo ainda não conectou um número de WhatsApp.",
        });
      }
      await ger.enviarParaGrupo(body.grupoJid, body.texto);
      return responderJson(res, 200, { ok: true });
    }

    if (method === "POST" && path === "/enviar-privado") {
      const body = await lerJsonBody(req);
      const instanciaId = normalizarInstancia(body.instancia);
      const ger = await obterInstanciaComRestauracaoSobDemanda(instanciaId);
      if (!ger) {
        return responderJson(res, 400, {
          erro: "Instância do WhatsApp não conectada.",
        });
      }
      await ger.enviarParaNumero(body.telefone, body.texto);
      return responderJson(res, 200, { ok: true });
    }

    if (method === "POST" && path === "/reconectar") {
      await promessaRestauracao;
      const body = await lerJsonBody(req);
      const instanciaId = normalizarInstancia(body.instancia);
      const ger = obterOuCriarInstancia(instanciaId);
      void ger.iniciar();
      return responderJson(res, 200, { ok: true, ...ger.obterStatus() });
    }

    if (method === "POST" && path === "/desconectar") {
      const body = await lerJsonBody(req);
      const instanciaId = normalizarInstancia(body.instancia);
      const ger = instancias.get(instanciaId);
      if (ger) {
        await ger.desconectar();
        instancias.delete(instanciaId);
      } else {
        await supabase
          .from("whatsapp_bot_sessoes")
          .delete()
          .eq("instancia", instanciaId);
      }
      return responderJson(res, 200, {
        ok: true,
        status: "desconectado",
        conectado: false,
        numeroConectado: null,
        nomeConectado: null,
        qrDataUrl: null,
        ultimoErro: null,
      });
    }

    return responderJson(res, 404, { erro: "rota_nao_encontrada" });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro interno no bot.";
    return responderJson(res, 400, { erro: msg });
  }
});

server.listen(PORT, () => {
  console.log(`[bot] Servidor Baileys multi-instância rodando na porta ${PORT}`);
  promessaRestauracao = restaurarInstanciasSalvas();
});

function encerrarProcesso(sinal) {
  console.log(`[bot] Recebido ${sinal}. Encerrando instâncias sem deslogar...`);
  for (const ger of instancias.values()) {
    ger.encerrarSemDeslogar();
  }
  server.close(() => {
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 3_000).unref();
}

process.on("SIGTERM", () => encerrarProcesso("SIGTERM"));
process.on("SIGINT", () => encerrarProcesso("SIGINT"));
