"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  Bug,
  CheckCircle2,
  HelpCircle,
  ImagePlus,
  Lightbulb,
  Send,
  X,
} from "lucide-react";
import { lerGrupoSalvo } from "@/src/components/GrupoSeletorTopo";
import { AutoGrowTextarea } from "@/src/components/AutoGrowTextarea";
import { lerRotasRecentes } from "@/src/components/RotaRastreador";
import {
  BUTTON_BASE,
  BUTTON_VARIANTS,
  ICON_SIZE,
  ICON_STROKE,
} from "@/src/components/uiTokens";
import { useDialogA11y } from "@/src/components/useDialogA11y";
import { prepararComprovanteParaUpload } from "@/src/lib/comprimir-imagem";
import type {
  FeedbackInicialPayload,
  PrintFeedbackArquivo,
} from "@/src/lib/feedback-evento";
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

export function FeedbackModal({
  aberto,
  onFechar,
  dadosIniciais,
}: {
  aberto: boolean;
  onFechar: () => void;
  dadosIniciais?: FeedbackInicialPayload | null;
}) {
  const pathname = usePathname();
  const tituloId = useId();
  const textareaId = useId();

  const [tipo, setTipo] = useState<TipoFeedback>(dadosIniciais?.tipo ?? "bug");
  const [mensagem, setMensagem] = useState(dadosIniciais?.mensagem ?? "");
  const [printArquivo, setPrintArquivo] = useState<PrintFeedbackArquivo | null>(
    dadosIniciais?.printArquivo ?? null,
  );
  const [preparandoPrint, setPreparandoPrint] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviado, setEnviado] = useState(false);
  const [alturaVisivel, setAlturaVisivel] = useState<number | null>(null);

  const modalRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!aberto || typeof window === "undefined") return;
    const vv = window.visualViewport;
    if (!vv) return;

    const atualizarAltura = () => {
      setAlturaVisivel(Math.round(vv.height));
    };

    const rafId = window.requestAnimationFrame(atualizarAltura);
    vv.addEventListener("resize", atualizarAltura);
    vv.addEventListener("scroll", atualizarAltura);

    return () => {
      window.cancelAnimationFrame(rafId);
      vv.removeEventListener("resize", atualizarAltura);
      vv.removeEventListener("scroll", atualizarAltura);
    };
  }, [aberto]);

  const previewPrintUrl = useMemo(
    () => (printArquivo ? URL.createObjectURL(printArquivo.blob) : null),
    [printArquivo],
  );

  useEffect(() => {
    if (!previewPrintUrl) return;
    return () => URL.revokeObjectURL(previewPrintUrl);
  }, [previewPrintUrl]);

  useEffect(() => {
    if (!aberto || !dadosIniciais?.mensagem) return;
    const el = textareaRef.current;
    if (!el) return;
    const pos = el.value.length;
    el.setSelectionRange(pos, pos);
  }, [aberto, dadosIniciais?.mensagem]);

  const fecharModal = useCallback(() => {
    if (enviando) return;
    setErro(null);
    setEnviado(false);
    onFechar();
  }, [enviando, onFechar]);

  async function selecionarPrint(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (file.type !== "image/jpeg" && file.type !== "image/png") {
      setErro("Envie apenas imagem JPG ou PNG para o print.");
      return;
    }

    setPreparandoPrint(true);
    setErro(null);
    try {
      const preparado = await prepararComprovanteParaUpload(file);
      if (
        preparado.contentType !== "image/jpeg" &&
        preparado.contentType !== "image/png"
      ) {
        setErro("Envie apenas imagem JPG ou PNG para o print.");
        return;
      }
      setPrintArquivo({
        nome: file.name,
        blob: preparado.blob,
        contentType: preparado.contentType,
        tamanhoBytes: preparado.tamanhoBytes,
      });
    } catch (err) {
      setErro(
        err instanceof Error
          ? err.message
          : "Não foi possível preparar a imagem.",
      );
    } finally {
      setPreparandoPrint(false);
    }
  }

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
      let printPath: string | undefined;

      if (printArquivo) {
        const urlRes = await fetch("/api/feedback/url-upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contentType: printArquivo.contentType,
            tamanhoBytes: printArquivo.tamanhoBytes,
          }),
        });
        const urlJson = (await urlRes.json().catch(() => ({}))) as {
          erro?: string;
          path?: string;
          signedUrl?: string;
        };

        if (!urlRes.ok || !urlJson.signedUrl || !urlJson.path) {
          setErro(
            urlJson.erro ||
              "Não foi possível enviar o print agora. Seu texto foi mantido.",
          );
          return;
        }

        const uploadRes = await fetch(urlJson.signedUrl, {
          method: "PUT",
          headers: { "Content-Type": printArquivo.contentType },
          body: printArquivo.blob,
        });

        if (!uploadRes.ok) {
          setErro(
            "Falha ao enviar a imagem do print. Seu texto foi mantido para tentar de novo.",
          );
          return;
        }

        printPath = urlJson.path;
      }

      const grupoIdQuery =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("grupoId")
          : null;
      const grupoId = grupoIdQuery || lerGrupoSalvo() || undefined;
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
          rota: pathname || "/inicio",
          rotas_recentes: rotasRecentes,
          viewport,
          pwa,
          print_path: printPath,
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
      setPrintArquivo(null);
    } catch {
      setErro(
        "Sem conexão no momento. Seu texto foi mantido para tentar novamente.",
      );
    } finally {
      setEnviando(false);
    }
  }

  if (!aberto) return null;

  const opcaoAtual =
    OPCOES_TIPO.find((o) => o.valor === tipo) ?? OPCOES_TIPO[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={tituloId}
      className="fixed inset-0 z-[80] flex items-start justify-center bg-[#021849]/85 px-3 pt-[calc(env(safe-area-inset-top)+1rem)] pb-4 backdrop-blur-sm sm:items-center sm:p-4"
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
        style={
          alturaVisivel
            ? { maxHeight: `${Math.max(240, alturaVisivel - 80)}px` }
            : undefined
        }
        className="relative z-10 max-h-[calc(100dvh-5rem-env(safe-area-inset-top))] w-full overflow-y-auto rounded-2xl border border-[#e2e8f0] bg-white p-4 shadow-2xl sm:max-h-[90dvh] sm:max-w-lg sm:p-5"
      >
        <div className="mb-3 flex items-start justify-between gap-3">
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
              <AutoGrowTextarea
                ref={textareaRef}
                id={textareaId}
                rows={3}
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

            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png"
                onChange={selecionarPrint}
                className="sr-only"
              />
              {printArquivo ? (
                <div className="flex items-center justify-between gap-2.5 rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] p-2.5 text-xs text-[#0066e6]">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {previewPrintUrl && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={previewPrintUrl}
                        alt="Prévia do print anexado"
                        className="h-12 w-12 shrink-0 rounded-lg border border-[#bfdbfe] object-cover object-top"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="truncate font-semibold">
                        Print anexado: {printArquivo.nome}
                      </p>
                      <p className="text-[11px] opacity-80">
                        {Math.max(1, Math.round(printArquivo.tamanhoBytes / 1024))} KB
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={enviando}
                    onClick={() => setPrintArquivo(null)}
                    aria-label="Remover print"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-white/60 disabled:opacity-50"
                  >
                    <X
                      size={ICON_SIZE.sm}
                      strokeWidth={ICON_STROKE}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={enviando || preparandoPrint}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-dashed border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2 text-xs font-semibold text-[#5a6270] transition hover:border-[#0066e6] hover:text-[#1a1a2e] disabled:opacity-50"
                >
                  <ImagePlus
                    size={ICON_SIZE.sm}
                    strokeWidth={ICON_STROKE}
                    aria-hidden="true"
                  />
                  <span>
                    {preparandoPrint
                      ? "Preparando imagem..."
                      : "Anexar print (opcional, JPG ou PNG)"}
                  </span>
                </button>
              )}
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
                disabled={enviando || preparandoPrint}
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
  );
}
