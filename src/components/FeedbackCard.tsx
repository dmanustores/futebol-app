"use client";

import { Suspense, useCallback, useEffect, useId, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Bug,
  CheckCircle2,
  HelpCircle,
  Lightbulb,
  MessageSquarePlus,
  Send,
  X,
} from "lucide-react";
import { lerGrupoSalvo } from "@/src/components/GrupoSeletorTopo";
import { lerRotasRecentes } from "@/src/components/RotaRastreador";
import {
  BUTTON_BASE,
  BUTTON_VARIANTS,
  ICON_SIZE,
  ICON_STROKE,
} from "@/src/components/uiTokens";
import { useDialogA11y } from "@/src/components/useDialogA11y";
import type { TipoFeedback } from "@/src/schemas/feedback";

const OPCOES_TIPO: {
  valor: TipoFeedback;
  label: string;
  placeholder: string;
}[] = [
  {
    valor: "bug",
    label: "Erro",
    placeholder: "Conte o que aconteceu e em qual botão ou tela você clicou...",
  },
  {
    valor: "sugestao",
    label: "Sugestão",
    placeholder: "Qual melhoria ajudaria o grupo no dia do jogo?",
  },
  {
    valor: "duvida",
    label: "Dúvida",
    placeholder: "O que ficou confuso ou você gostaria de entender melhor?",
  },
];

function TipoIcone({ tipo }: { tipo: TipoFeedback }) {
  const props = {
    size: ICON_SIZE.sm,
    strokeWidth: ICON_STROKE,
    "aria-hidden": true as const,
  };
  switch (tipo) {
    case "bug":
      return <Bug {...props} />;
    case "sugestao":
      return <Lightbulb {...props} />;
    case "duvida":
      return <HelpCircle {...props} />;
  }
}

function FeedbackQueryTrigger({ onAbrir }: { onAbrir: () => void }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (searchParams.get("feedback") === "1") {
      onAbrir();
      router.replace(pathname || "/perfil", { scroll: false });
    }
  }, [onAbrir, pathname, router, searchParams]);

  return null;
}

export function FeedbackCard() {
  const pathname = usePathname();
  const tituloId = useId();
  const textareaId = useId();

  const [aberto, setAberto] = useState(false);
  const [tipo, setTipo] = useState<TipoFeedback>("bug");
  const [mensagem, setMensagem] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviado, setEnviado] = useState(false);

  const modalRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const abrirModal = useCallback(() => {
    setErro(null);
    setEnviado(false);
    setAberto(true);
  }, []);

  const fecharModal = useCallback(() => {
    if (enviando) return;
    setAberto(false);
    setErro(null);
  }, [enviando]);

  useDialogA11y({
    aberto,
    onFechar: fecharModal,
    containerRef: modalRef,
    initialFocusRef: textareaRef,
    bloquearFechar: enviando,
  });

  async function enviarRelato(e: React.FormEvent) {
    e.preventDefault();
    if (enviando) return;

    const textoLimpo = mensagem.trim();
    if (textoLimpo.length < 5) {
      setErro("Escreva pelo menos 5 caracteres para enviar seu relato.");
      textareaRef.current?.focus();
      return;
    }

    setEnviando(true);
    setErro(null);

    try {
      const grupoId = lerGrupoSalvo() || undefined;
      const rotasRecentes = lerRotasRecentes();
      const viewport =
        typeof window !== "undefined"
          ? `${window.innerWidth}x${window.innerHeight}`
          : undefined;
      const pwa =
        typeof window !== "undefined"
          ? window.matchMedia("(display-mode: standalone)").matches ||
            Boolean(
              (window.navigator as Navigator & { standalone?: boolean })
                .standalone,
            )
          : undefined;

      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tipo,
          mensagem: textoLimpo,
          grupo_id: grupoId,
          rota: pathname || "/perfil",
          rotas_recentes: rotasRecentes,
          viewport,
          pwa,
        }),
      });

      const json = (await res.json().catch(() => ({}))) as { erro?: string };
      if (!res.ok) {
        setErro(
          json.erro ||
            "Não foi possível enviar agora. Seu texto foi mantido para tentar de novo.",
        );
        return;
      }

      setEnviado(true);
      setMensagem("");
    } catch {
      setErro(
        "Sem conexão no momento. Seu texto foi mantido para tentar novamente.",
      );
    } finally {
      setEnviando(false);
    }
  }

  const opcaoAtual =
    OPCOES_TIPO.find((o) => o.valor === tipo) ?? OPCOES_TIPO[0];

  return (
    <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5">
      <Suspense fallback={null}>
        <FeedbackQueryTrigger onAbrir={abrirModal} />
      </Suspense>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold tracking-tight text-[#1a1a2e]">
            Ajuda e sugestões
          </h2>
          <p className="mt-1 text-xs text-[#5a6270]">
            Encontrou algum erro ou tem uma ideia para melhorar o Peneira FC?
            Envie direto para o responsável pelo app.
          </p>
        </div>
        <button
          type="button"
          onClick={abrirModal}
          className={`${BUTTON_BASE} ${BUTTON_VARIANTS.secondary} shrink-0 text-xs`}
        >
          <MessageSquarePlus
            size={ICON_SIZE.sm}
            strokeWidth={ICON_STROKE}
            aria-hidden="true"
          />
          <span>Enviar relato</span>
        </button>
      </div>

      {aberto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={tituloId}
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#021849]/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
        >
          <button
            type="button"
            tabIndex={-1}
            aria-label="Fechar janela de relato"
            onClick={fecharModal}
            className="absolute inset-0 cursor-default"
          />

          <div
            ref={modalRef}
            tabIndex={-1}
            className="relative z-10 max-h-[90dvh] w-full overflow-y-auto rounded-t-3xl border border-[#e2e8f0] bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:max-w-lg sm:rounded-2xl"
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h3
                  id={tituloId}
                  className="text-base font-extrabold tracking-tight text-[#1a1a2e]"
                >
                  Ajuda e sugestões
                </h3>
                <p className="mt-0.5 text-xs text-[#5a6270]">
                  A tela atual e o aparelho são enviados junto para agilizar.
                </p>
              </div>
              <button
                type="button"
                onClick={fecharModal}
                disabled={enviando}
                aria-label="Fechar"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#e2e8f0] bg-[#f8fafc] text-[#5a6270] transition hover:bg-[#f1f5f9] hover:text-[#1a1a2e] disabled:opacity-50"
              >
                <X size={ICON_SIZE.md} strokeWidth={ICON_STROKE} aria-hidden="true" />
              </button>
            </div>

            {enviado ? (
              <div className="space-y-4">
                <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-800">
                  <CheckCircle2
                    size={ICON_SIZE.md}
                    strokeWidth={ICON_STROKE}
                    className="mt-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  <div className="text-sm">
                    <p className="font-bold">
                      Recebemos! Obrigado por ajudar a melhorar o app.
                    </p>
                    <p className="mt-1 text-xs opacity-90">
                      Seu relato já está na fila de análise.
                    </p>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={fecharModal}
                    className={`${BUTTON_BASE} ${BUTTON_VARIANTS.primary}`}
                  >
                    Fechar
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={enviarRelato} className="space-y-4">
                <div>
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#5a6270]">
                    Tipo do relato
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {OPCOES_TIPO.map((opcao) => {
                      const selecionado = tipo === opcao.valor;
                      return (
                        <button
                          key={opcao.valor}
                          type="button"
                          onClick={() => setTipo(opcao.valor)}
                          aria-pressed={selecionado}
                          className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                            selecionado
                              ? "border-[#0066e6] bg-[#e8f4ff] text-[#0066e6]"
                              : "border-[#e2e8f0] bg-[#f8fafc] text-[#5a6270] hover:bg-[#f1f5f9] hover:text-[#1a1a2e]"
                          }`}
                        >
                          <TipoIcone tipo={opcao.valor} />
                          <span>{opcao.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label
                      htmlFor={textareaId}
                      className="text-xs font-bold uppercase tracking-wider text-[#5a6270]"
                    >
                      Mensagem
                    </label>
                    <span className="text-xs font-medium text-[#5a6270]">
                      {mensagem.length}/1000
                    </span>
                  </div>
                  <textarea
                    ref={textareaRef}
                    id={textareaId}
                    rows={4}
                    maxLength={1000}
                    value={mensagem}
                    onChange={(e) => {
                      setMensagem(e.target.value);
                      if (erro) setErro(null);
                    }}
                    placeholder={opcaoAtual.placeholder}
                    className="w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#1a1a2e] placeholder:text-[#5a6270]/70 focus:border-[#0066e6]"
                  />
                </div>

                {erro && (
                  <p
                    role="alert"
                    className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700"
                  >
                    {erro}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={fecharModal}
                    disabled={enviando}
                    className={`${BUTTON_BASE} ${BUTTON_VARIANTS.secondary}`}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={enviando}
                    className={`${BUTTON_BASE} ${BUTTON_VARIANTS.primary}`}
                  >
                    <Send
                      size={ICON_SIZE.sm}
                      strokeWidth={ICON_STROKE}
                      aria-hidden="true"
                    />
                    <span>{enviando ? "Enviando..." : "Enviar"}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
