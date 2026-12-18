"use client";

import { useMemo, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { formatarTelefone } from "@/src/lib/telefone";
import { AppLoader } from "@/src/components/AppLoader";
import { BotaoReportarErro } from "@/src/components/BotaoReportarErro";
import { useSelecaoGrupoSincronizada } from "@/src/components/GrupoSeletorTopo";
import { useGrupos } from "@/src/components/GruposProvider";
import { usePendentesNotificacao } from "@/src/components/PendentesNotificacaoProvider";
import { resolverPermissoesGrupo, temPermissaoGestao } from "@/src/domain/permissoes";
import type { GrupoConfigDados } from "@/src/schemas/grupos";

interface GrupoItem {
  id: string;
  nome: string;
  codigo_convite?: string;
  papel_adm: boolean;
  papel_fiscal: boolean;
  config?: GrupoConfigDados;
}

interface PendenteItem {
  id: string;
  apelido: string;
  posicao: "linha" | "goleiro";
  criado_em: string;
  adiado_em?: string | null;
  usuario: {
    id: string;
    nome: string;
    telefone: string;
    email: string | null;
  };
}

export function PendentesClient() {
  const searchParams = useSearchParams();
  const grupoIdQuery = searchParams.get("grupoId");
  const { removerLocal, recarregar } = usePendentesNotificacao();

  const { grupos: gruposCtx } = useGrupos();
  const gruposIniciais = useMemo(
    () =>
      (gruposCtx as GrupoItem[]).filter((g) =>
        temPermissaoGestao(
          {
            papelAdm: Boolean(g.papel_adm),
            papelFiscal: Boolean(g.papel_fiscal),
            permissoes: resolverPermissoesGrupo(g.config?.permissoes),
          },
          "pend.gerenciar",
        ),
      ),
    [gruposCtx],
  );
  const [gruposExtras, setGruposExtras] = useState<GrupoItem[] | null>(null);
  const grupos = gruposExtras ?? gruposIniciais;
  const setGrupos = (updater: (prev: GrupoItem[]) => GrupoItem[]) =>
    setGruposExtras((prev) => updater(prev ?? gruposIniciais));
  const [grupoId] = useSelecaoGrupoSincronizada(grupos, grupoIdQuery);
  const [pendentes, setPendentes] = useState<PendenteItem[]>([]);
  const [podeRenovarConvite, setPodeRenovarConvite] = useState(false);
  const [carregando, setCarregando] = useState(() => grupos.length > 0);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [acoesIds, setAcoesIds] = useState<Record<string, boolean>>({});
  const [renovando, setRenovando] = useState(false);

  useEffect(() => {
    if (!grupoId) return;
    let ativo = true;
    fetch(`/api/grupos/${grupoId}/pendentes`)
      .then(async (res) => {
        const data = await res.json();
        if (!ativo) return;
        if (!res.ok) {
          setErro(data.erro || "Erro ao carregar pendentes.");
        } else {
          setErro(null);
          setPendentes(data.pendentes ?? []);
          setPodeRenovarConvite(Boolean(data.permissoes?.podeRenovarConvite));
        }
      })
      .catch(() => {
        if (ativo) setErro("Erro de conexão.");
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, [grupoId]);

  useEffect(() => {
    function aoAtualizar(event: Event) {
      const detail = (
        event as CustomEvent<{ membroId?: string; acao?: string }>
      ).detail;
      if (!detail?.membroId) return;
      if (detail.acao === "adiar") {
        setPendentes((prev) =>
          prev.map((p) =>
            p.id === detail.membroId
              ? { ...p, adiado_em: new Date().toISOString() }
              : p,
          ),
        );
      } else {
        setPendentes((prev) => prev.filter((p) => p.id !== detail.membroId));
      }
    }
    window.addEventListener("pendentes:atualizado", aoAtualizar);
    return () => window.removeEventListener("pendentes:atualizado", aoAtualizar);
  }, []);

  const grupoAtual = grupos.find((g) => g.id === grupoId);
  const aguardando = useMemo(
    () => pendentes.filter((p) => !p.adiado_em),
    [pendentes],
  );
  const paraAprovarDepois = useMemo(
    () => pendentes.filter((p) => Boolean(p.adiado_em)),
    [pendentes],
  );

  async function decidir(
    membroId: string,
    acao: "aprovar" | "recusar" | "adiar",
  ) {
    if (!grupoId || acoesIds[membroId]) return;
    setAcoesIds((prev) => ({ ...prev, [membroId]: true }));
    setMensagem(null);
    setErro(null);

    try {
      const res = await fetch(
        `/api/grupos/${grupoId}/pendentes/${membroId}/${acao}`,
        { method: "POST" },
      );
      const data = await res.json();
      if (!res.ok) {
        const jaProcessado =
          res.status === 409 ||
          res.status === 404 ||
          data.codigo === "cadastro_nao_esta_pendente" ||
          data.erro === "cadastro_nao_esta_pendente";

        if (jaProcessado) {
          setPendentes((prev) => prev.filter((p) => p.id !== membroId));
          removerLocal(membroId);
          void recarregar();
          setMensagem(
            data.erro && data.erro !== "cadastro_nao_esta_pendente"
              ? data.erro
              : "Este cadastro já foi processado anteriormente.",
          );
          return;
        }

        setErro(data.erro || "Não foi possível processar a ação.");
        return;
      }
      if (acao === "adiar") {
        setPendentes((prev) =>
          prev.map((p) =>
            p.id === membroId
              ? { ...p, adiado_em: data.adiado_em ?? new Date().toISOString() }
              : p,
          ),
        );
        removerLocal(membroId);
        void recarregar();
        setMensagem(
          'Cadastro movido para "Para aprovar depois" (não gera mais alertas).',
        );
        return;
      }

      setPendentes((prev) => prev.filter((p) => p.id !== membroId));
      removerLocal(membroId);
      void recarregar();
      setMensagem(
        acao === "aprovar"
          ? "Cadastro aprovado com sucesso."
          : "Cadastro recusado.",
      );
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setAcoesIds((prev) => {
        const next = { ...prev };
        delete next[membroId];
        return next;
      });
    }
  }

  async function copiarLinkConvite() {
    if (!grupoAtual?.codigo_convite) return;
    const url = `${window.location.origin}/cadastro/${grupoAtual.codigo_convite}`;
    try {
      await navigator.clipboard.writeText(url);
      setErro(null);
      setMensagem("Link de convite copiado!");
    } catch {
      setErro("Não foi possível copiar o link automaticamente.");
    }
  }

  async function renovarConvite() {
    if (!grupoId || renovando) return;
    setRenovando(true);
    setMensagem(null);
    setErro(null);
    try {
      const res = await fetch(`/api/grupos/${grupoId}/convite/renovar`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível renovar o convite.");
        return;
      }
      setGrupos((prev) =>
        prev.map((g) =>
          g.id === grupoId ? { ...g, codigo_convite: data.codigo_convite } : g,
        ),
      );
      setMensagem("Novo link de convite gerado!");
    } catch {
      setErro("Erro de conexão ao renovar código de convite.");
    } finally {
      setRenovando(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#1a1a2e]">
          Cadastros pendentes
        </h1>
        <p className="text-sm text-[#5a6270]">
          Aprove ou recuse solicitações de entrada no grupo.
        </p>
      </div>

      {grupoAtual?.codigo_convite && (
        <section className="rounded-2xl border border-[#d5dbe6] bg-gradient-to-br from-white via-[#f8fbff] to-[#eaf2ff] p-5 text-[#0f172a] shadow-sm dark:border-[#1e3a6e] dark:from-[#021849] dark:via-[#06204f] dark:to-[#0a2a6b] dark:text-white">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#0066e6] dark:text-[#38c6ff]">
            Link de convite — {grupoAtual.nome}
          </p>
          <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-center">
            <code className="w-full truncate rounded-xl border border-[#d5dbe6] bg-white px-3.5 py-2 text-xs text-[#334155] dark:border-[#3c506f] dark:bg-[#021849]/60 dark:text-[#c5d5e9] sm:flex-1">
              /cadastro/{grupoAtual.codigo_convite}
            </code>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
              <button
                type="button"
                onClick={copiarLinkConvite}
                className="min-h-11 rounded-xl bg-[#0066e6] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd]"
              >
                Copiar link
              </button>
              {podeRenovarConvite && (
                <button
                  type="button"
                  disabled={renovando}
                  onClick={renovarConvite}
                  className="min-h-11 rounded-xl border border-[#d5dbe6] bg-white px-3.5 py-2 text-xs font-semibold text-[#334155] transition hover:bg-[#f1f5f9] disabled:opacity-60 dark:border-[#3c506f] dark:bg-[#0a2a6b]/80 dark:text-[#c5d5e9] dark:hover:bg-[#0a2a6b] dark:hover:text-white"
                >
                  {renovando ? "Renovando..." : "Renovar código"}
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {mensagem && (
        <div className="rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] px-3.5 py-2.5 text-sm font-semibold text-[#0066e6]">
          {mensagem}
        </div>
      )}
      {erro && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700"
        >
          <span className="min-w-0 flex-1 break-words">{erro}</span>
          <BotaoReportarErro mensagemErro={erro} />
        </div>
      )}

      <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5">
        {carregando ? (
          <AppLoader mensagem="Carregando cadastros pendentes..." />
        ) : grupos.length === 0 ? (
          <p className="text-sm text-[#5a6270]">
            Você não é ADM nem FISCAL de nenhum grupo.
          </p>
        ) : aguardando.length === 0 ? (
          <p className="rounded-xl bg-[#f4f7fc] p-4 text-center text-sm text-[#5a6270]">
            Nenhum cadastro aguardando aprovação imediata neste grupo.
          </p>
        ) : (
          <ul className="divide-y divide-[#f1f5f9]">
            {aguardando.map((p) => (
              <li
                key={p.id}
                className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="font-bold text-[#1a1a2e] break-words">
                    {p.usuario.nome}{" "}
                    <span className="font-normal text-[#5a6270]">
                      ({p.apelido})
                    </span>
                  </p>
                  <p className="text-xs text-[#5a6270]">
                    {formatarTelefone(p.usuario.telefone)} · Posição:{" "}
                    <span className="font-semibold capitalize text-[#1a1a2e]">
                      {p.posicao}
                    </span>
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2 sm:flex sm:shrink-0">
                  <button
                    type="button"
                    disabled={Boolean(acoesIds[p.id])}
                    onClick={() => decidir(p.id, "aprovar")}
                    className="min-h-11 rounded-xl bg-[#0066e6] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60"
                  >
                    Aprovar
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(acoesIds[p.id])}
                    onClick={() => decidir(p.id, "adiar")}
                    className="min-h-11 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 transition hover:bg-amber-100 disabled:opacity-60 dark:border-amber-400/40 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-950/70"
                  >
                    Depois
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(acoesIds[p.id])}
                    onClick={() => decidir(p.id, "recusar")}
                    className="min-h-11 rounded-xl border border-red-200 px-3.5 py-2 text-xs font-bold text-red-700 transition hover:bg-red-50 disabled:opacity-60"
                  >
                    Recusar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {!carregando && paraAprovarDepois.length > 0 && (
        <section className="rounded-2xl border border-amber-200 bg-white p-5 dark:border-amber-400/30">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#1a1a2e]">
                Para aprovar depois ({paraAprovarDepois.length})
              </h2>
              <p className="text-xs text-[#5a6270]">
                Cadastros em espera — não disparam alertas nem travam a fila principal.
              </p>
            </div>
          </div>

          <ul className="divide-y divide-[#f1f5f9]">
            {paraAprovarDepois.map((p) => (
              <li
                key={p.id}
                className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="font-bold text-[#1a1a2e] break-words">
                    {p.usuario.nome}{" "}
                    <span className="font-normal text-[#5a6270]">
                      ({p.apelido})
                    </span>
                  </p>
                  <p className="text-xs text-[#5a6270]">
                    {formatarTelefone(p.usuario.telefone)} · Posição:{" "}
                    <span className="font-semibold capitalize text-[#1a1a2e]">
                      {p.posicao}
                    </span>
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
                  <button
                    type="button"
                    disabled={Boolean(acoesIds[p.id])}
                    onClick={() => decidir(p.id, "aprovar")}
                    className="min-h-11 rounded-xl bg-[#0066e6] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60"
                  >
                    Aprovar
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(acoesIds[p.id])}
                    onClick={() => decidir(p.id, "recusar")}
                    className="min-h-11 rounded-xl border border-red-200 px-4 py-2 text-xs font-bold text-red-700 transition hover:bg-red-50 disabled:opacity-60"
                  >
                    Recusar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
