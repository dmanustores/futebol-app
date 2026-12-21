"use client";

import { Fragment, Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { obterComunicadosPendentesDeduplicado } from "@/src/lib/comunicados-cache";
import { ChevronRight, Sparkles } from "lucide-react";
import { AppLoader } from "@/src/components/AppLoader";
import { useGrupoSalvo } from "@/src/components/GrupoSeletorTopo";
import { resolverGrupoId } from "@/src/components/GruposProvider";
import { useDialogA11y } from "@/src/components/useDialogA11y";
import { WhatsappIcon } from "@/src/components/WhatsappIcon";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";
import { formatarDataHoraFuso } from "@/src/domain/tempo";

interface AvisoItem {
  id: string;
  tipo: string;
  texto: string;
  criado_em: string;
  caminhoDestino?: string;
  whatsappUrl: string | null;
}

interface GrupoMuralItem {
  id: string;
  nome: string;
  podeVerMural?: boolean;
  podeCompartilharWpp?: boolean;
}

interface NovidadeAtiva {
  id: string;
  titulo: string;
  mensagem: string;
  versao: string | null;
  criado_em: string;
}

function montarWhatsappNoCliente(aviso: AvisoItem): string | null {
  if (!aviso.whatsappUrl) return null;
  if (typeof window === "undefined" || !aviso.caminhoDestino) {
    return aviso.whatsappUrl;
  }
  const urlDestino = `${window.location.origin}${aviso.caminhoDestino}`;
  const limpo = aviso.texto.trim();
  const textoFinal = limpo.includes(urlDestino)
    ? limpo
    : `${limpo}\n\n🔗 ${urlDestino}`;
  return `https://wa.me/?text=${encodeURIComponent(textoFinal)}`;
}

/**
 * Renderiza o texto do aviso com formatação segura em negrito para:
 * - Trechos entre asteriscos (*Time A:*) usados no padrão WhatsApp
 * - Prefixos de times no início da linha (Time A:, TIME B:, Time Azul:, etc.)
 */
function renderizarTextoAviso(texto: string) {
  const linhas = texto.split("\n");
  return linhas.map((linha, idxLinha) => {
    const partes = linha.split(/(\*[^*\n]+\*)/g);
    const conteudoLinha = partes.map((parte, idxParte) => {
      if (parte.startsWith("*") && parte.endsWith("*") && parte.length > 2) {
        return (
          <strong
            key={`${idxLinha}-${idxParte}`}
            className="font-bold text-[#021849] dark:text-white"
          >
            {parte.slice(1, -1)}
          </strong>
        );
      }

      const matchTime = parte.match(/^(\s*Time\s+[^:\n]{1,25}:)(.*)$/i);
      if (idxParte === 0 && matchTime) {
        return (
          <Fragment key={`${idxLinha}-${idxParte}`}>
            <strong className="font-bold text-[#021849] dark:text-white">
              {matchTime[1]}
            </strong>
            {matchTime[2]}
          </Fragment>
        );
      }

      return <Fragment key={`${idxLinha}-${idxParte}`}>{parte}</Fragment>;
    });

    return (
      <Fragment key={idxLinha}>
        {conteudoLinha}
        {idxLinha < linhas.length - 1 && <br />}
      </Fragment>
    );
  });
}

function MuralAvisosConteudo({
  grupos,
}: {
  grupos: GrupoMuralItem[];
}) {
  const searchParams = useSearchParams();
  const grupoSalvo = useGrupoSalvo();
  const grupoIdQuery = searchParams.get("grupoId") ?? "";
  const grupoId = resolverGrupoId(grupos, grupoIdQuery, grupoSalvo);
  const grupoAtivo = grupos.find((g) => g.id === grupoId) ?? grupos[0] ?? null;
  const podeVerMural = grupoAtivo?.podeVerMural ?? true;
  const podeCompartilharWpp = grupoAtivo?.podeCompartilharWpp ?? true;

  const [avisos, setAvisos] = useState<AvisoItem[]>([]);
  const [novidades, setNovidades] = useState<NovidadeAtiva[]>([]);
  const [modalNovidadesAberto, setModalNovidadesAberto] = useState(false);
  const modalNovidadesRef = useRef<HTMLDivElement>(null);
  const fecharNovidadesRef = useRef<HTMLButtonElement>(null);
  const [grupoCarregadoId, setGrupoCarregadoId] = useState<string | null>(null);
  const carregando = Boolean(grupoId) && podeVerMural && grupoCarregadoId !== grupoId;

  useDialogA11y({
    aberto: modalNovidadesAberto && novidades.length > 0,
    onFechar: () => setModalNovidadesAberto(false),
    containerRef: modalNovidadesRef,
    initialFocusRef: fecharNovidadesRef,
  });

  useEffect(() => {
    let ativo = true;
    obterComunicadosPendentesDeduplicado()
      .then((data) => {
        if (!ativo || !data) return;
        const lista = Array.isArray(data.ativos)
          ? (data.ativos as NovidadeAtiva[])
          : [];
        setNovidades(lista);
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, []);

  useEffect(() => {
    if (!grupoId || !podeVerMural) return;
    let ativo = true;
    fetch(`/api/grupos/${grupoId}/avisos`)
      .then(async (r) => {
        const data = await r.json();
        return { ok: r.ok, data };
      })
      .then(({ ok, data }) => {
        if (!ativo) return;
        setAvisos(ok ? (data.avisos ?? []) : []);
      })
      .finally(() => {
        if (ativo) setGrupoCarregadoId(grupoId);
      });
    return () => {
      ativo = false;
    };
  }, [grupoId, podeVerMural]);

  if (grupos.length === 0 || (!podeVerMural && novidades.length === 0)) return null;

  return (
    <>
      <section className="flex flex-1 flex-col rounded-2xl border border-[#e2e8f0] bg-white p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold tracking-tight text-[#1a1a2e]">
          Mural de avisos
        </h2>
        {grupoAtivo && (
          <span className="shrink-0 rounded-full border border-[#bfdbfe] bg-[#eef6ff] px-2.5 py-0.5 text-[11px] font-bold text-[#0066e6] dark:border-[#1e3a6e] dark:bg-[#0d2147] dark:text-[#7cc4ff]">
            {grupoAtivo.nome}
          </span>
        )}
      </div>

      {novidades.length > 0 && (
        <button
          type="button"
          onClick={() => setModalNovidadesAberto(true)}
          className="mb-4 w-full rounded-xl border border-[#bfdbfe] bg-[#eef6ff] p-3.5 text-left transition-colors hover:bg-[#dbeafe] dark:border-[#1e3a6e] dark:bg-[#0d2147]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#0066e6] dark:text-[#7cc4ff]">
              <Sparkles
                size={ICON_SIZE.sm}
                strokeWidth={ICON_STROKE}
                aria-hidden="true"
              />
              Novidades do sistema
            </span>
            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#0066e6] px-2.5 py-0.5 text-[11px] font-semibold text-white">
              {novidades.length > 1
                ? `Ver todas (${novidades.length})`
                : "Ver detalhes"}
              <ChevronRight size={13} strokeWidth={2.2} aria-hidden="true" />
            </span>
          </div>

          <p className="mt-2 text-sm font-semibold leading-snug text-[#021849] dark:text-white">
            {novidades[0].titulo}
          </p>
          <p className="mt-1 text-xs text-[#475569] dark:text-[#9fb3d1]">
            {novidades.length > 1
              ? `+${novidades.length - 1} ${novidades.length - 1 === 1 ? "novidade recente" : "novidades recentes"} · toque para abrir`
              : "Toque para ver os detalhes"}
          </p>
        </button>
      )}

      {podeVerMural && (
        <div className="flex-1 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3.5 dark:border-[#1e3a6e] dark:bg-[#081636] xl:max-h-[340px] xl:overflow-y-auto">
          {carregando ? (
            <AppLoader mensagem="Carregando avisos..." compacto />
          ) : avisos.length === 0 ? (
            <p className="rounded-xl bg-[#f4f7fc] p-4 text-center text-xs text-[#5a6270] dark:bg-[#0d2147]/50 dark:text-[#9fb3d1]">
              Nenhum aviso ativo para o jogo atual.
            </p>
          ) : (
            <ul className="divide-y divide-[#e2e8f0] dark:divide-[#1e3a6e]">
              {avisos.slice(0, 10).map((a) => {
                const whatsappHref = podeCompartilharWpp
                  ? montarWhatsappNoCliente(a)
                  : null;
                return (
                  <li key={a.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-3">
                      <p className="min-w-0 flex-1 whitespace-pre-line text-sm text-[#1a1a2e] dark:text-[#f1f5f9]">
                        {renderizarTextoAviso(a.texto)}
                      </p>
                      {whatsappHref && (
                        <a
                          href={whatsappHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Compartilhar no WhatsApp"
                          aria-label="Compartilhar aviso no WhatsApp"
                          className="inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-full transition hover:scale-105 hover:opacity-90"
                        >
                          <WhatsappIcon className="h-7 w-7" />
                        </a>
                      )}
                    </div>
                    <p className="mt-1.5 text-xs capitalize text-[#5a6270] dark:text-[#9fb3d1]">
                      {formatarDataHoraFuso(a.criado_em)}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
      </section>

      {modalNovidadesAberto && novidades.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Novidades do sistema"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalNovidadesAberto(false);
          }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#021849]/60 p-4 backdrop-blur-[2px] sm:items-center"
        >
          <div
            ref={modalNovidadesRef}
            tabIndex={-1}
            className="w-full max-w-md space-y-4 rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-2xl dark:border-[#1e3a6e] dark:bg-[#0d1e3d]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e8f4ff] px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-[#0066e6] dark:bg-[#0066e6]/25 dark:text-[#7cc4ff]">
                <Sparkles
                  size={ICON_SIZE.sm}
                  strokeWidth={ICON_STROKE}
                  aria-hidden="true"
                />
                {novidades.length > 1 ? "Novidades do sistema" : "Novidade no app"}
              </span>
              {novidades.length > 1 && (
                <span className="text-xs font-semibold text-[#475569] dark:text-[#9fb3d1]">
                  {novidades.length} atualizações
                </span>
              )}
            </div>

            <ul className="max-h-[55vh] space-y-3 overflow-y-auto pr-1">
              {novidades.map((n) => (
                <li
                  key={n.id}
                  className="space-y-1.5 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3.5 dark:border-[#1e3a6e] dark:bg-[#09162e]"
                >
                  <h3 className="text-sm font-bold text-[#021849] dark:text-white">
                    {n.titulo}
                  </h3>
                  <p className="whitespace-pre-line text-xs leading-relaxed text-[#475569] dark:text-[#cbd5e1]">
                    {n.mensagem}
                  </p>
                  {(n.versao || n.criado_em) && (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {n.versao && (
                        <span className="rounded-full bg-[#e8f4ff] px-2 py-0.5 text-[11px] font-semibold text-[#0066e6] dark:bg-[#0066e6]/25 dark:text-[#7cc4ff]">
                          {n.versao}
                        </span>
                      )}
                      {n.criado_em && (
                        <span className="text-[11px] capitalize text-[#64748b] dark:text-[#94a3b8]">
                          {formatarDataHoraFuso(n.criado_em)}
                        </span>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>

            <button
              ref={fecharNovidadesRef}
              type="button"
              onClick={() => setModalNovidadesAberto(false)}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#0066e6] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0052bd]"
            >
              Fechar
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function MuralAvisosClient({
  grupos,
}: {
  grupos: GrupoMuralItem[];
}) {
  if (grupos.length === 0) return null;
  return (
    <Suspense fallback={null}>
      <MuralAvisosConteudo grupos={grupos} />
    </Suspense>
  );
}
