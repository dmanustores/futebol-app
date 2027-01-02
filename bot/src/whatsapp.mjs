import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
} from "@whiskeysockets/baileys";
import pino from "pino";
import QRCode from "qrcode";
import { useSupabaseAuthState } from "./auth-supabase.mjs";
import { tratarComandoGrupo } from "./comandos.mjs";

const INTERVALO_FILA_MS = 1_500;

export function criarGerenciadorWhatsapp({
  supabase,
  instancia = "principal",
  appUrl = "",
}) {
  const logger = pino({ level: process.env.LOG_LEVEL || "warn" });

  let sock = null;
  let limparSessaoAtual = null;
  let status = "desconectado"; // desconectado | conectando | aguardando_qr | conectado
  let qrDataUrl = null;
  let numeroConectado = null;
  let nomeConectado = null;
  let ultimoErro = null;
  let tentativasReconexao = 0;
  let timerReconexao = null;
  let iniciando = false;

  // Fila simples para evitar rajadas de mensagens simultâneas
  let filaEnvio = Promise.resolve();

  function agendarReconexao() {
    if (timerReconexao) clearTimeout(timerReconexao);
    const atrasoMs = Math.min(30_000, 2_000 * Math.pow(1.6, tentativasReconexao));
    tentativasReconexao += 1;
    console.log(
      `[bot] Agendando reconexão em ${Math.round(atrasoMs / 1000)}s (tentativa ${tentativasReconexao})...`,
    );
    timerReconexao = setTimeout(() => {
      timerReconexao = null;
      void iniciar();
    }, atrasoMs);
  }

  async function iniciar() {
    if (iniciando || status === "conectado" || (status === "conectando" && sock)) {
      return;
    }
    iniciando = true;
    status = "conectando";
    ultimoErro = null;

    try {
      if (timerReconexao) {
        clearTimeout(timerReconexao);
        timerReconexao = null;
      }

      if (sock) {
        try {
          sock.ev.removeAllListeners();
          sock.end(undefined);
        } catch {
          // ignora
        }
        sock = null;
      }

      const auth = await useSupabaseAuthState(supabase, instancia);
      limparSessaoAtual = auth.limparSessao;

      let version;
      try {
        const latest = await fetchLatestBaileysVersion();
        version = latest.version;
      } catch {
        version = undefined;
      }

      sock = makeWASocket({
        version,
        logger,
        auth: {
          creds: auth.state.creds,
          keys: makeCacheableSignalKeyStore(auth.state.keys, logger),
        },
        browser: ["Peneira FC Bot", "Chrome", "1.0.0"],
        syncFullHistory: false,
        markOnlineOnConnect: false,
        generateHighQualityLinkPreview: false,
      });

      sock.ev.on("creds.update", auth.saveCreds);

      sock.ev.on("messages.upsert", async ({ messages, type }) => {
        // Ignora sincronização de mensagens antigas; processa apenas novas mensagens em tempo real
        if (type !== "notify" || !Array.isArray(messages)) return;

        for (const msg of messages) {
          try {
            if (!msg?.message || msg.key?.fromMe) continue;
            const remoteJid = msg.key?.remoteJid || "";
            if (!remoteJid.endsWith("@g.us")) continue;

            const conteudo =
              msg.message.ephemeralMessage?.message ||
              msg.message.viewOnceMessage?.message ||
              msg.message;
            const texto =
              conteudo?.conversation ||
              conteudo?.extendedTextMessage?.text ||
              "";
            if (!texto.trim()) continue;

            const resposta = await tratarComandoGrupo({
              supabase,
              instancia,
              grupoJid: remoteJid,
              textoMensagem: texto,
              appUrl,
            });

            if (resposta) {
              await enviarParaGrupo(remoteJid, resposta);
            }
          } catch (err) {
            console.error("[bot] Erro ao processar comando no grupo:", err);
          }
        }
      });

      sock.ev.on("connection.update", async (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
          status = "aguardando_qr";
          numeroConectado = null;
          nomeConectado = null;
          try {
            qrDataUrl = await QRCode.toDataURL(qr, {
              width: 300,
              margin: 2,
            });
          } catch (err) {
            console.error("[bot] Erro ao gerar QR Code:", err);
          }
        }

        if (connection === "open") {
          status = "conectado";
          qrDataUrl = null;
          ultimoErro = null;
          tentativasReconexao = 0;
          const user = sock?.user;
          numeroConectado = user?.id ? user.id.split(":")[0] : null;
          nomeConectado = user?.name || null;
          console.log(`[bot] Conectado ao WhatsApp: ${numeroConectado || "OK"}`);
        }

        if (connection === "close") {
          const statusCode =
            lastDisconnect?.error?.output?.statusCode ??
            lastDisconnect?.error?.statusCode;
          const deslogado = statusCode === DisconnectReason.loggedOut;
          const substituida = statusCode === DisconnectReason.connectionReplaced;

          qrDataUrl = null;
          numeroConectado = null;
          nomeConectado = null;

          if (deslogado) {
            status = "desconectado";
            ultimoErro = "Sessão encerrada no WhatsApp. Gere um novo QR Code para reconectar.";
            console.warn("[bot] Sessão deslogada (401). Limpando credenciais...");
            if (limparSessaoAtual) {
              await limparSessaoAtual();
            }
            // Reinicia automaticamente já pronto para exibir um novo QR Code
            tentativasReconexao = 0;
            agendarReconexao();
          } else if (substituida) {
            status = "desconectado";
            ultimoErro = "Conexão substituída por outra instância (código 440).";
            console.warn("[bot] Conexão substituída por outra instância (440). Aguardando sem loop.");
          } else {
            status = "conectando";
            ultimoErro = `Conexão interrompida (código ${statusCode ?? "desconhecido"}). Reconectando...`;
            agendarReconexao();
          }
        }
      });
    } catch (err) {
      status = "desconectado";
      ultimoErro = err instanceof Error ? err.message : "Falha ao iniciar Baileys.";
      console.error("[bot] Falha ao iniciar:", err);
      agendarReconexao();
    } finally {
      iniciando = false;
    }
  }

  function obterStatus() {
    return {
      status,
      conectado: status === "conectado",
      numeroConectado,
      nomeConectado,
      qrDataUrl,
      ultimoErro,
    };
  }

  async function aguardarConexaoSeConectando(timeoutMs = 10_000) {
    if (status !== "conectando" && !iniciando) return;
    const limite = Date.now() + timeoutMs;
    while ((status === "conectando" || iniciando) && Date.now() < limite) {
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  async function listarGrupos() {
    await aguardarConexaoSeConectando();
    if (!sock || status !== "conectado") {
      throw new Error("Bot não está conectado ao WhatsApp.");
    }
    const mapa = await sock.groupFetchAllParticipating();
    return Object.values(mapa || {})
      .map((g) => ({
        id: g.id,
        subject: g.subject || g.id,
        size: Array.isArray(g.participants) ? g.participants.length : g.size,
      }))
      .filter((g) => typeof g.id === "string" && g.id.endsWith("@g.us"))
      .sort((a, b) => a.subject.localeCompare(b.subject, "pt-BR"));
  }

  async function enfileirarEnvio(jid, texto) {
    const msg = String(texto || "").trim();
    if (!msg) {
      throw new Error("Mensagem vazia.");
    }
    await aguardarConexaoSeConectando();
    if (!sock || status !== "conectado") {
      throw new Error("Bot não está conectado ao WhatsApp.");
    }

    const tarefa = filaEnvio.then(async () => {
      if (!sock || status !== "conectado") {
        throw new Error("Bot não está conectado ao WhatsApp.");
      }
      let timerEnvio;
      try {
        await Promise.race([
          sock.sendMessage(jid, { text: msg }),
          new Promise((_, reject) => {
            timerEnvio = setTimeout(
              () => reject(new Error("Tempo esgotado ao enviar mensagem pelo WhatsApp.")),
              15_000,
            );
          }),
        ]);
      } finally {
        if (timerEnvio) clearTimeout(timerEnvio);
      }
      await new Promise((r) => setTimeout(r, INTERVALO_FILA_MS));
    });

    filaEnvio = tarefa.catch(() => {});
    await tarefa;
  }

  async function enviarParaGrupo(grupoJid, texto) {
    const jid = String(grupoJid || "").trim();
    if (!jid.endsWith("@g.us")) {
      throw new Error("Envio permitido apenas para grupos do WhatsApp (@g.us).");
    }
    await enfileirarEnvio(jid, texto);
  }

  async function enviarParaNumero(telefone, texto) {
    const digitos = String(telefone || "").replace(/\D/g, "");
    if (digitos.length < 10 || digitos.length > 15) {
      throw new Error("Número de telefone WhatsApp inválido.");
    }
    const comDdi =
      digitos.length === 10 || digitos.length === 11 ? `55${digitos}` : digitos;
    await enfileirarEnvio(`${comDdi}@s.whatsapp.net`, texto);
  }

  async function desconectar() {
    if (timerReconexao) {
      clearTimeout(timerReconexao);
      timerReconexao = null;
    }
    if (sock) {
      try {
        await sock.logout();
      } catch {
        try {
          sock.end(undefined);
        } catch {
          // ignora
        }
      }
      sock = null;
    }
    if (limparSessaoAtual) {
      await limparSessaoAtual();
    }
    status = "desconectado";
    qrDataUrl = null;
    numeroConectado = null;
    nomeConectado = null;
    ultimoErro = null;
    tentativasReconexao = 0;
  }

  function encerrarSemDeslogar() {
    if (timerReconexao) {
      clearTimeout(timerReconexao);
      timerReconexao = null;
    }
    if (sock) {
      try {
        sock.ev.removeAllListeners();
        sock.end(undefined);
      } catch {
        // ignora
      }
      sock = null;
    }
    status = "desconectado";
  }

  return {
    iniciar,
    obterStatus,
    listarGrupos,
    enviarParaGrupo,
    enviarParaNumero,
    desconectar,
    encerrarSemDeslogar,
  };
}
