import http from "node:http";
import { createClient } from "@supabase/supabase-js";
import { criarGerenciadorWhatsapp } from "./whatsapp.mjs";

const PORT = Number(process.env.PORT || 3001);
const SUPABASE_URL = process.env.SUPABASE_URL?.trim();
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const BOT_SECRET = process.env.BOT_SECRET?.trim();
const BOT_INSTANCE = process.env.BOT_INSTANCE?.trim() || "principal";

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

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const whatsapp = criarGerenciadorWhatsapp({
  supabase,
  instancia: BOT_INSTANCE,
});

function responderJson(res, status, dados) {
  const body = JSON.stringify(dados);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function autenticado(req) {
  const authHeader = req.headers.authorization || "";
  const secretHeader = req.headers["x-bot-secret"] || "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : String(secretHeader).trim();
  return token.length > 0 && token === BOT_SECRET;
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

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const path = url.pathname;
  const method = req.method || "GET";

  // Healthcheck público para Render / cron-job.org (não expõe dados sensíveis)
  if (method === "GET" && (path === "/" || path === "/health")) {
    const info = whatsapp.obterStatus();
    return responderJson(res, 200, {
      ok: true,
      status: info.status,
      conectado: info.conectado,
    });
  }

  if (!autenticado(req)) {
    return responderJson(res, 401, { erro: "nao_autorizado" });
  }

  try {
    if (method === "GET" && path === "/status") {
      return responderJson(res, 200, whatsapp.obterStatus());
    }

    if (method === "GET" && path === "/grupos") {
      const grupos = await whatsapp.listarGrupos();
      return responderJson(res, 200, { grupos });
    }

    if (method === "POST" && path === "/enviar-grupo") {
      const body = await lerJsonBody(req);
      await whatsapp.enviarParaGrupo(body.grupoJid, body.texto);
      return responderJson(res, 200, { ok: true });
    }

    if (method === "POST" && path === "/reconectar") {
      void whatsapp.iniciar();
      return responderJson(res, 200, { ok: true, ...whatsapp.obterStatus() });
    }

    if (method === "POST" && path === "/desconectar") {
      await whatsapp.desconectar();
      void whatsapp.iniciar();
      return responderJson(res, 200, { ok: true, ...whatsapp.obterStatus() });
    }

    return responderJson(res, 404, { erro: "rota_nao_encontrada" });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro interno no bot.";
    return responderJson(res, 400, { erro: msg });
  }
});

server.listen(PORT, () => {
  console.log(`[bot] Servidor Baileys rodando na porta ${PORT} (instância: ${BOT_INSTANCE})`);
  void whatsapp.iniciar();
});
