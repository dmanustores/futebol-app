"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AppLoader } from "@/src/components/AppLoader";
import { resolverGrupoId, useGrupos } from "@/src/components/GruposProvider";
import { formatarDataHoraFuso } from "@/src/domain/tempo";
import { Toast } from "@/src/components/Toast";

interface GrupoItem {
  id: string;
  nome: string;
  papel_adm: boolean;
  papel_fiscal: boolean;
}

interface TitularPresenca {
  id: string;
  membro_id: string;
  ordem: number;
  apelido: string;
  posicao: string;
  forma_pagamento: string;
  status_pagamento: string;
  presenca: "presente" | "falta" | null;
}

interface AdvertenciaItem {
  id: string;
  membro_id: string;
  apelido: string;
  motivo: string;
  criado_em: string;
}

interface PresencaResponse {
  grupo: { id: string; nome: string; fuso: string };
  jogo: {
    id: string;
    data_hora: string;
    status: string;
    prazo_presenca: string;
    dentro_prazo: boolean;
  } | null;
  titulares: TitularPresenca[];
  advertenciasAtivas: AdvertenciaItem[];
  membrosAtivos: Array<{ id: string; apelido: string }>;
  permissoes: { podeGerenciarAdm: boolean };
}

export function PresencaGestaoClient() {
  const searchParams = useSearchParams();
  const grupoIdQuery = searchParams.get("grupoId");

  const { grupos: gruposCtx } = useGrupos();
  const grupos = useMemo(
    () =>
      (gruposCtx as GrupoItem[]).filter((g) => g.papel_adm || g.papel_fiscal),
    [gruposCtx],
  );
  const [grupoSelecionadoId, setGrupoId] = useState("");
  const grupoId = resolverGrupoId(grupos, grupoSelecionadoId, grupoIdQuery);
  const [dados, setDados] = useState<PresencaResponse | null>(null);
  const [carregando, setCarregando] = useState(() => grupos.length > 0);
  const [salvandoIds, setSalvandoIds] = useState<Record<string, boolean>>({});
  const loadSeqRef = useRef(0);

  // Advertência manual (ADM)
  const [membroAdvId, setMembroAdvId] = useState("");
  const [motivoAdv, setMotivoAdv] = useState("");
  const [aplicandoAdv, setAplicandoAdv] = useState(false);

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastTipo, setToastTipo] = useState<"sucesso" | "erro">("sucesso");
  const fecharToast = useCallback(() => setToastMsg(null), []);

  const carregar = useCallback(async (idGrupo: string) => {
    const seq = ++loadSeqRef.current;
    try {
      const res = await fetch(`/api/grupos/${idGrupo}/presenca`);
      if (seq !== loadSeqRef.current) return;
      const json = (await res.json()) as PresencaResponse & { erro?: string };
      if (seq !== loadSeqRef.current) return;
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Erro ao carregar presença.");
        return;
      }
      setDados(json);
    } catch {
      if (seq === loadSeqRef.current) {
        setToastTipo("erro");
        setToastMsg("Erro de conexão.");
      }
    } finally {
      if (seq === loadSeqRef.current) {
        setCarregando(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!grupoId) return;
    let ativo = true;
    (async () => {
      await carregar(grupoId);
      if (!ativo) return;
    })();
    return () => {
      ativo = false;
    };
  }, [grupoId, carregar]);

  async function marcarPresenca(
    item: TitularPresenca,
    presenca: "presente" | "falta",
  ) {
    if (item.presenca === presenca || !dados || salvandoIds[item.id]) return;

    const anterior = item.presenca;
    setSalvandoIds((prev) => ({ ...prev, [item.id]: true }));
    // Atualização otimista
    setDados((prev) =>
      prev
        ? {
            ...prev,
            titulares: prev.titulares.map((t) =>
              t.id === item.id ? { ...t, presenca } : t,
            ),
          }
        : prev,
    );

    try {
      const res = await fetch(`/api/inscricoes/${item.id}/presenca`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ presenca }),
      });
      const json = await res.json();
      if (!res.ok) {
        setDados((prev) =>
          prev
            ? {
                ...prev,
                titulares: prev.titulares.map((t) =>
                  t.id === item.id ? { ...t, presenca: anterior } : t,
                ),
              }
            : prev,
        );
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível salvar.");
        return;
      }

      setToastTipo("sucesso");
      setToastMsg(
        json.advertenciaGerada
          ? "Falta registrada e advertência automática aplicada!"
          : presenca === "presente"
            ? "Presença registrada."
            : "Falta registrada.",
      );
      if (json.advertenciaGerada) {
        void carregar(grupoId);
      }
    } catch {
      setDados((prev) =>
        prev
          ? {
              ...prev,
              titulares: prev.titulares.map((t) =>
                t.id === item.id ? { ...t, presenca: anterior } : t,
              ),
            }
          : prev,
      );
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setSalvandoIds((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
    }
  }

  async function marcarTodosPresentes() {
    if (!dados?.jogo?.dentro_prazo) return;
    const pendentes = dados.titulares.filter(
      (t) => t.presenca !== "presente" && !salvandoIds[t.id],
    );
    if (pendentes.length === 0) return;

    const ids = pendentes.map((p) => p.id);
    const anteriores = new Map(pendentes.map((p) => [p.id, p.presenca]));

    setSalvandoIds((prev) => {
      const next = { ...prev };
      for (const id of ids) next[id] = true;
      return next;
    });
    setDados((prev) =>
      prev
        ? {
            ...prev,
            titulares: prev.titulares.map((t) =>
              ids.includes(t.id) ? { ...t, presenca: "presente" } : t,
            ),
          }
        : prev,
    );

    try {
      const resultados = await Promise.all(
        pendentes.map(async (item) => {
          try {
            const res = await fetch(`/api/inscricoes/${item.id}/presenca`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ presenca: "presente" }),
            });
            return { id: item.id, ok: res.ok };
          } catch {
            return { id: item.id, ok: false };
          }
        }),
      );
      const falhos = new Set(
        resultados.filter((r) => !r.ok).map((r) => r.id),
      );
      if (falhos.size > 0) {
        setDados((prev) =>
          prev
            ? {
                ...prev,
                titulares: prev.titulares.map((t) =>
                  falhos.has(t.id)
                    ? { ...t, presenca: anteriores.get(t.id) ?? null }
                    : t,
                ),
              }
            : prev,
        );
        setToastTipo("erro");
        setToastMsg(
          `Não foi possível salvar ${falhos.size} jogador(es). Tente novamente.`,
        );
      } else {
        setToastTipo("sucesso");
        setToastMsg(`${pendentes.length} presença(s) registrada(s).`);
      }
    } finally {
      setSalvandoIds((prev) => {
        const next = { ...prev };
        for (const id of ids) delete next[id];
        return next;
      });
    }
  }

  async function aplicarAdvertenciaManual(e: React.FormEvent) {
    e.preventDefault();
    if (!membroAdvId || motivoAdv.trim().length < 3) return;

    setAplicandoAdv(true);
    try {
      const res = await fetch(`/api/membros/${membroAdvId}/advertencias`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          motivo: motivoAdv.trim(),
          jogoId: dados?.jogo?.id,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível aplicar advertência.");
        return;
      }
      setMembroAdvId("");
      setMotivoAdv("");
      setToastTipo("sucesso");
      setToastMsg("Advertência aplicada.");
      await carregar(grupoId);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setAplicandoAdv(false);
    }
  }

  async function revogarAdvertencia(adv: AdvertenciaItem) {
    if (salvandoIds[adv.id]) return;
    setSalvandoIds((prev) => ({ ...prev, [adv.id]: true }));
    try {
      const res = await fetch(`/api/advertencias/${adv.id}/revogar`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Não foi possível revogar.");
        return;
      }
      setToastTipo("sucesso");
      setToastMsg(`Advertência de ${adv.apelido} revogada.`);
      await carregar(grupoId);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setSalvandoIds((prev) => {
        const next = { ...prev };
        delete next[adv.id];
        return next;
      });
    }
  }

  const fuso = dados?.grupo.fuso || "America/Sao_Paulo";

  return (
    <div className="space-y-6">
      <Toast mensagem={toastMsg} tipo={toastTipo} onFechar={fecharToast} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#1a1a2e]">
            Presença e advertências
          </h1>
          <p className="text-sm text-[#5a6270]">
            Falta de quem marcou pagamento no local gera advertência automática
            para o próximo jogo.
          </p>
        </div>

        {grupos.length > 1 && (
          <select
            value={grupoId}
            onChange={(e) => {
              setCarregando(true);
              setGrupoId(e.target.value);
            }}
            className="rounded-xl border border-[#cbd5e1] bg-white px-3.5 py-2 text-sm font-medium text-[#1a1a2e] outline-none focus:border-[#0066e6]"
          >
            {grupos.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nome}
              </option>
            ))}
          </select>
        )}
      </div>

      {carregando ? (
        <AppLoader mensagem="Carregando presença e advertências..." />
      ) : !dados ? (
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 text-sm text-[#5a6270]">
          Nenhum dado encontrado.
        </div>
      ) : (
        <>
          {/* Lista de titulares para presença */}
          <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5">
            {dados.jogo ? (
              <>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#f1f5f9] pb-3">
                  <div>
                    <p className="text-sm font-bold capitalize text-[#1a1a2e]">
                      Jogo: {formatarDataHoraFuso(dados.jogo.data_hora, fuso)}
                    </p>
                    <p className="text-xs text-[#5a6270]">
                      Prazo para marcar:{" "}
                      {formatarDataHoraFuso(dados.jogo.prazo_presenca, fuso)}
                    </p>
                  </div>
                  {!dados.jogo.dentro_prazo ? (
                    <span className="rounded-full bg-[#f1f5f9] px-3 py-1 text-xs font-semibold text-[#5a6270]">
                      Prazo encerrado
                    </span>
                  ) : (
                    dados.titulares.some((t) => t.presenca !== "presente") && (
                      <button
                        type="button"
                        disabled={Object.keys(salvandoIds).length > 0}
                        onClick={marcarTodosPresentes}
                        className="inline-flex min-h-11 items-center rounded-xl border border-[#0066e6] bg-[#e8f4ff] px-3.5 py-2 text-xs font-bold text-[#0066e6] transition hover:bg-[#d8ebff] disabled:opacity-50"
                      >
                        ✓ Marcar todos presentes
                      </button>
                    )
                  )}
                </div>

                {dados.titulares.length === 0 ? (
                  <p className="rounded-xl bg-[#f4f7fc] p-4 text-center text-sm text-[#5a6270]">
                    Nenhum titular ativo neste jogo.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#f1f5f9]">
                    {dados.titulares.map((t, idx) => (
                      <li
                        key={t.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                      >
                        <div>
                          <p className="text-sm font-semibold text-[#1a1a2e]">
                            {idx + 1}. {t.apelido}
                          </p>
                          <p className="text-xs text-[#5a6270]">
                            {t.status_pagamento === "local"
                              ? "Pagamento no local (falta gera advertência)"
                              : "Pix"}
                          </p>
                        </div>

                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            disabled={
                              !dados.jogo?.dentro_prazo ||
                              Boolean(salvandoIds[t.id])
                            }
                            onClick={() => marcarPresenca(t, "presente")}
                            className={`inline-flex min-h-11 items-center rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                              t.presenca === "presente"
                                ? "border-[#0066e6] bg-[#0066e6] text-white shadow-sm"
                                : "border-[#e2e8f0] bg-white text-[#1a1a2e] hover:bg-[#f4f7fc]"
                            } disabled:opacity-50`}
                          >
                            ✓ Presente
                          </button>
                          <button
                            type="button"
                            disabled={
                              !dados.jogo?.dentro_prazo ||
                              Boolean(salvandoIds[t.id])
                            }
                            onClick={() => marcarPresenca(t, "falta")}
                            className={`inline-flex min-h-11 items-center rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                              t.presenca === "falta"
                                ? "border-red-600 bg-red-600 text-white shadow-sm"
                                : "border-[#e2e8f0] bg-white text-[#1a1a2e] hover:bg-[#f4f7fc]"
                            } disabled:opacity-50`}
                          >
                            ✕ Falta
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <p className="text-sm text-[#5a6270]">Nenhum jogo encontrado.</p>
            )}
          </section>

          {/* Advertências ativas */}
          <section className="space-y-4 rounded-2xl border border-[#e2e8f0] bg-white p-5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#1a1a2e]">
              Advertências ativas ({dados.advertenciasAtivas.length})
            </h2>

            {dados.advertenciasAtivas.length === 0 ? (
              <p className="rounded-xl bg-[#f4f7fc] p-4 text-center text-sm text-[#5a6270]">
                Nenhuma advertência ativa no grupo.
              </p>
            ) : (
              <ul className="divide-y divide-[#f1f5f9]">
                {dados.advertenciasAtivas.map((adv) => (
                  <li
                    key={adv.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div>
                      <p className="text-sm font-bold text-[#1a1a2e]">
                        {adv.apelido}
                      </p>
                      <p className="text-xs text-[#5a6270]">{adv.motivo}</p>
                    </div>
                    {dados.permissoes.podeGerenciarAdm && (
                      <button
                        type="button"
                        disabled={Boolean(salvandoIds[adv.id])}
                        onClick={() => revogarAdvertencia(adv)}
                        className="inline-flex min-h-11 items-center rounded-xl border border-[#cbd5e1] bg-white px-3.5 py-2 text-xs font-semibold text-[#1a1a2e] transition hover:bg-[#f4f7fc] disabled:opacity-50"
                      >
                        Revogar
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {dados.permissoes.podeGerenciarAdm &&
              dados.membrosAtivos.length > 0 && (
                <form
                  onSubmit={aplicarAdvertenciaManual}
                  className="space-y-2.5 border-t border-[#f1f5f9] pt-4"
                >
                  <p className="text-xs font-bold uppercase tracking-wider text-[#5a6270]">
                    Aplicar advertência manual (ADM)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <select
                      required
                      value={membroAdvId}
                      onChange={(e) => setMembroAdvId(e.target.value)}
                      className="min-h-11 rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3 py-2 text-xs font-medium text-[#1a1a2e] outline-none focus:border-[#0066e6] focus:bg-white"
                    >
                      <option value="">Escolha o membro...</option>
                      {dados.membrosAtivos.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.apelido}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      required
                      minLength={3}
                      placeholder="Motivo da advertência"
                      value={motivoAdv}
                      onChange={(e) => setMotivoAdv(e.target.value)}
                      className="min-h-11 min-w-48 flex-1 rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3 py-2 text-xs text-[#1a1a2e] outline-none focus:border-[#0066e6] focus:bg-white"
                    />
                    <button
                      type="submit"
                      disabled={aplicandoAdv}
                      className="inline-flex min-h-11 items-center rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-amber-700 disabled:opacity-60"
                    >
                      {aplicandoAdv ? "Aplicando..." : "Aplicar"}
                    </button>
                  </div>
                </form>
              )}
          </section>
        </>
      )}
    </div>
  );
}
