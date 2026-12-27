"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Building2,
  Check,
  Copy,
  Megaphone,
  MessageSquare,
  ShieldCheck,
  Smartphone,
  Users,
  X,
} from "lucide-react";
import { MENSAGEM_COMANDO_APP_SISTEMA } from "@/src/domain/mensagens-catalogo";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";

const COMANDOS_LOCAIS = [
  {
    id: "backup",
    titulo: "1. Gerar backup local (.json.gz + SHA-256)",
    comando: "npm run backup:db",
  },
  {
    id: "restore",
    titulo: "2. Validar restauração (dry-run seguro)",
    comando: "npm run restore:db -- backups/SEU-ARQUIVO.json.gz",
  },
  {
    id: "rls",
    titulo: "3. Testar isolamento RLS no Supabase",
    comando: "npm run test:rls",
  },
] as const;

const CARDS_SUPERADMIN = [
  {
    href: "/superadmin/grupos",
    label: "Grupos",
    descricao: "Criar, editar e gerenciar",
    icon: "grupos" as const,
  },
  {
    href: "/superadmin/usuarios",
    label: "Usuários",
    descricao: "Contas, senhas e acessos",
    icon: "usuarios" as const,
  },
  {
    href: "/superadmin/novidades",
    label: "Novidades",
    descricao: "Comunicados globais",
    icon: "novidades" as const,
  },
  {
    href: "/superadmin/feedbacks",
    label: "Feedbacks",
    descricao: "Relatos e radar de erros",
    icon: "feedbacks" as const,
  },
];

function SuperadminCardIcon({
  name,
}: {
  name: (typeof CARDS_SUPERADMIN)[number]["icon"];
}) {
  const props = {
    size: ICON_SIZE.md,
    strokeWidth: ICON_STROKE,
    "aria-hidden": true as const,
  };
  switch (name) {
    case "grupos":
      return <Building2 {...props} />;
    case "usuarios":
      return <Users {...props} />;
    case "novidades":
      return <Megaphone {...props} />;
    case "feedbacks":
      return <MessageSquare {...props} />;
  }
}

export default function SuperadminHubPage() {
  const [modalSegurancaAberta, setModalSegurancaAberta] = useState(false);
  const [modalAppBotAberta, setModalAppBotAberta] = useState(false);
  const [copiadoId, setCopiadoId] = useState<string | null>(null);

  async function copiarComando(id: string, texto: string) {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiadoId(id);
      setTimeout(() => setCopiadoId((atual) => (atual === id ? null : atual)), 2000);
    } catch {
      // ignora se clipboard não estiver disponível
    }
  }

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[#d5dbe6] bg-gradient-to-br from-white via-[#f8fbff] to-[#eaf2ff] p-5 text-[#0f172a] shadow-sm dark:border-[#1e3a6e] dark:from-[#021849] dark:via-[#06204f] dark:to-[#0a2a6b] dark:text-white">
        <p className="text-[0.6875rem] font-bold uppercase tracking-widest text-[#0066e6] dark:text-[#38c6ff]">
          Administração Global
        </p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#0f172a] dark:text-white">
          Painel Superadmin
        </h1>
        <p className="mt-1 text-xs text-[#475569] dark:text-[#c5d5e9]">
          Escolha a área global que deseja gerenciar na plataforma.
        </p>
      </section>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {CARDS_SUPERADMIN.map((card) => (
          <Link
            key={card.href}
            href={card.href}
            className="group relative flex flex-col justify-between gap-3 rounded-2xl border border-[#e2e8f0] bg-white p-4 transition hover:border-[#cbd5e1] active:scale-[0.98]"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="icon-futuristic-blue flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#0066e6] dark:text-[#38bdf8]">
                <span className="icon-futuristic-svg flex items-center justify-center">
                  <SuperadminCardIcon name={card.icon} />
                </span>
              </span>
              <span className="text-xs font-bold text-[#475569] transition group-hover:translate-x-0.5 group-hover:text-[#0066e6]">
                →
              </span>
            </div>

            <div className="min-w-0">
              <p className="text-sm leading-snug font-extrabold text-[#1a1a2e]">
                {card.label}
              </p>
              <p className="mt-0.5 text-xs leading-snug text-[#5a6270]">
                {card.descricao}
              </p>
            </div>
          </Link>
        ))}

        <button
          type="button"
          onClick={() => setModalSegurancaAberta(true)}
          className="group relative flex flex-col justify-between gap-3 rounded-2xl border border-[#e2e8f0] bg-white p-4 text-left transition hover:border-[#cbd5e1] active:scale-[0.98]"
        >
          <div className="flex w-full items-start justify-between gap-2">
            <span className="icon-futuristic-blue flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#0066e6] dark:text-[#38bdf8]">
              <ShieldCheck
                size={ICON_SIZE.md}
                strokeWidth={ICON_STROKE}
                className="icon-futuristic-svg"
                aria-hidden
              />
            </span>
            <span className="text-xs font-bold text-[#475569] transition group-hover:translate-x-0.5 group-hover:text-[#0066e6]">
              →
            </span>
          </div>

          <div className="min-w-0">
            <p className="text-sm leading-snug font-extrabold text-[#1a1a2e]">
              Segurança
            </p>
            <p className="mt-0.5 text-xs leading-snug text-[#5a6270]">
              Backup e RLS local
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setModalAppBotAberta(true)}
          className="group relative flex flex-col justify-between gap-3 rounded-2xl border border-[#e2e8f0] bg-white p-4 text-left transition hover:border-[#cbd5e1] active:scale-[0.98]"
        >
          <div className="flex w-full items-start justify-between gap-2">
            <span className="icon-futuristic-blue flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#0066e6] dark:text-[#38bdf8]">
              <Smartphone
                size={ICON_SIZE.md}
                strokeWidth={ICON_STROKE}
                className="icon-futuristic-svg"
                aria-hidden
              />
            </span>
            <span className="text-xs font-bold text-[#475569] transition group-hover:translate-x-0.5 group-hover:text-[#0066e6]">
              →
            </span>
          </div>

          <div className="min-w-0">
            <p className="text-sm leading-snug font-extrabold text-[#1a1a2e]">
              Bot (!app)
            </p>
            <p className="mt-0.5 text-xs leading-snug text-[#5a6270]">
              Atalho e resenha do app
            </p>
          </div>
        </button>
      </section>

      {modalSegurancaAberta && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-seguranca-titulo"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-xl dark:border-[#1e3a6e] dark:bg-[#0d1e3d]">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e8f4ff] text-[#0066e6] dark:bg-[#0066e6]/20 dark:text-[#38c6ff]">
                  <ShieldCheck size={18} strokeWidth={ICON_STROKE} aria-hidden />
                </span>
                <div>
                  <h2
                    id="modal-seguranca-titulo"
                    className="text-sm font-extrabold text-[#1a1a2e] dark:text-[#f1f5f9]"
                  >
                    Backup e Segurança (execução local)
                  </h2>
                  <p className="text-xs text-[#5a6270] dark:text-[#9fb3d1]">
                    Rode no terminal local com <code>.env.local</code>.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalSegurancaAberta(false)}
                aria-label="Fechar"
                className="rounded-lg p-1.5 text-[#64748b] transition hover:bg-[#f1f5f9] hover:text-[#0f172a] dark:text-[#9fb3d1] dark:hover:bg-[#162d59] dark:hover:text-white"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mt-4 space-y-2">
              {COMANDOS_LOCAIS.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 dark:border-[#1e3a6e] dark:bg-[#08152e]"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-[#475569] dark:text-[#9fb3d1]">
                      {item.titulo}
                    </p>
                    <code className="block truncate font-mono text-xs text-[#0f172a] dark:text-[#e2e8f0]">
                      {item.comando}
                    </code>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copiarComando(item.id, item.comando)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#cbd5e1] bg-white px-2.5 py-1.5 text-xs font-bold text-[#1e293b] transition hover:border-[#0066e6] hover:text-[#0066e6] dark:border-[#2a4a84] dark:bg-[#0d1e3d] dark:text-[#e2e8f0]"
                  >
                    {copiadoId === item.id ? (
                      <>
                        <Check size={13} aria-hidden />
                        Copiado
                      </>
                    ) : (
                      <>
                        <Copy size={13} aria-hidden />
                        Copiar
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>

            <p className="mt-3 text-[11px] leading-relaxed text-[#5a6270] dark:text-[#9fb3d1]">
              Para restaurar de fato após conferir o dry-run, adicione{" "}
              <code>--confirm</code> ao final do passo 2.
            </p>
          </div>
        </div>
      )}

      {modalAppBotAberta && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-app-bot-titulo"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-xl dark:border-[#1e3a6e] dark:bg-[#0d1e3d]">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e8f4ff] text-[#0066e6] dark:bg-[#0066e6]/20 dark:text-[#38c6ff]">
                  <Smartphone size={18} strokeWidth={ICON_STROKE} aria-hidden />
                </span>
                <div>
                  <h2
                    id="modal-app-bot-titulo"
                    className="text-sm font-extrabold text-[#1a1a2e] dark:text-[#f1f5f9]"
                  >
                    Comando !app do Bot
                  </h2>
                  <p className="text-xs text-[#5a6270] dark:text-[#9fb3d1]">
                    Mensagem fixa do sistema — oculta para ADM e Fiscal.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalAppBotAberta(false)}
                aria-label="Fechar"
                className="rounded-lg p-1.5 text-[#64748b] transition hover:bg-[#f1f5f9] hover:text-[#0f172a] dark:text-[#9fb3d1] dark:hover:bg-[#162d59] dark:hover:text-white"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {["!app", "!site", "!link", "!baixar", "!instalar"].map((cmd) => (
                <span
                  key={cmd}
                  className="rounded-full border border-[#bfdbfe] bg-[#e8f4ff] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#0066e6] dark:border-[#254580] dark:bg-[#0b2454] dark:text-[#93c5fd]"
                >
                  {cmd}
                </span>
              ))}
            </div>

            <pre className="mt-3 max-h-64 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3 font-sans text-xs leading-relaxed text-[#0f172a] dark:border-[#1e3a6e] dark:bg-[#08152e] dark:text-[#e2e8f0]">
              {MENSAGEM_COMANDO_APP_SISTEMA}
            </pre>

            <div className="mt-3 flex items-center justify-between gap-2">
              <p className="text-[11px] text-[#5a6270] dark:text-[#9fb3d1]">
                O link final usa a variável <code>APP_URL</code> do bot.
              </p>
              <button
                type="button"
                onClick={() =>
                  void copiarComando("comando-app", MENSAGEM_COMANDO_APP_SISTEMA)
                }
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#cbd5e1] bg-white px-2.5 py-1.5 text-xs font-bold text-[#1e293b] transition hover:border-[#0066e6] hover:text-[#0066e6] dark:border-[#2a4a84] dark:bg-[#0d1e3d] dark:text-[#e2e8f0]"
              >
                {copiadoId === "comando-app" ? (
                  <>
                    <Check size={13} aria-hidden />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy size={13} aria-hidden />
                    Copiar
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
