"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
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

  const [grupos, setGrupos] = useState<GrupoItem[]>([]);
  const [grupoId, setGrupoId] = useState("");
  const [dados, setDados] = useState<PresencaResponse | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [salvandoId, setSalvandoId] = useState<string | null>(null);

  // Advertência manual (ADM)
  const [membroAdvId, setMembroAdvId] = useState("");
  const [motivoAdv, setMotivoAdv] = useState("");
  const [aplicandoAdv, setAplicandoAdv] = useState(false);

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastTipo, setToastTipo] = useState<"sucesso" | "erro">("sucesso");
  const fecharToast = useCallback(() => setToastMsg(null), []);

  const carregar = useCallback(async (idGrupo: string) => {
    try {
      const res = await fetch(`/api/grupos/${idGrupo}/presenca`);
      const json = (await res.json()) as PresencaResponse & { erro?: string };
      if (!res.ok) {
        setToastTipo("erro");
        setToastMsg(json.erro || "Erro ao carregar presença.");
        return;
      }
      setDados(json);
    } catch {
      setToastTipo("erro");
      setToastMsg("Erro de conexão.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    let ativo = true;
    fetch("/api/grupos")
      .then((r) => r.json())
      .then((data) => {
        if (!ativo) return;
        const lista = ((data.grupos ?? []) as GrupoItem[]).filter(
          (g) => g.papel_adm || g.papel_fiscal,
        );
        setGrupos(lista);
        if (lista.length > 0) {
          const inicial =
            lista.find((g) => g.id === grupoIdQuery)?.id ?? lista[0].id;
          setGrupoId(inicial);
        } else {
          setCarregando(false);
        }
      })
      .catch(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, [grupoIdQuery]);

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
    if (item.presenca === presenca || !dados) return;

    const anterior = item.presenca;
    setSalvandoId(item.id);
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
      await carregar(grupoId);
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
      setSalvandoId(null);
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
    setSalvandoId(adv.id);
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
      setSalvandoId(null);
    }
  }

  const fuso = dados?.grupo.fuso || "America/Sao_Paulo";

  return (
    <div className="space-y-6">
      <Toast mensagem={toastMsg} tipo={toastTipo} onFechar={fecharToast} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900">
            Presença e advertências
          </h1>
          <p className="text-sm text-zinc-500">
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
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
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
        <p className="text-sm text-zinc-500">Carregando...</p>
      ) : !dados ? (
        <p className="text-sm text-zinc-500">Nenhum dado encontrado.</p>
      ) : (
        <>
          {/* Lista de titulares para presença */}
          <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
            {dados.jogo ? (
              <>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
                  <div>
                    <p className="text-sm font-semibold capitalize text-zinc-900">
                      Jogo: {formatarDataHoraFuso(dados.jogo.data_hora, fuso)}
                    </p>
                    <p className="text-xs text-zinc-500">
                      Prazo para marcar:{" "}
                      {formatarDataHoraFuso(dados.jogo.prazo_presenca, fuso)}
                    </p>
                  </div>
                  {!dados.jogo.dentro_prazo && (
                    <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-600">
                      Prazo encerrado
                    </span>
                  )}
                </div>

                {dados.titulares.length === 0 ? (
                  <p className="text-sm text-zinc-500">
                    Nenhum titular ativo neste jogo.
                  </p>
                ) : (
                  <ul className="divide-y divide-zinc-100">
                    {dados.titulares.map((t, idx) => (
                      <li
                        key={t.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                      >
                        <div>
                          <p className="text-sm font-medium text-zinc-900">
                            {idx + 1}. {t.apelido}
                          </p>
                          <p className="text-xs text-zinc-500">
                            {t.status_pagamento === "local"
                              ? "Pagamento no local (falta gera advertência)"
                              : "Pix"}
                          </p>
                        </div>

                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            disabled={
                              !dados.jogo?.dentro_prazo || salvandoId === t.id
                            }
                            onClick={() => marcarPresenca(t, "presente")}
                            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                              t.presenca === "presente"
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                            } disabled:opacity-50`}
                          >
                            Presente
                          </button>
                          <button
                            type="button"
                            disabled={
                              !dados.jogo?.dentro_prazo || salvandoId === t.id
                            }
                            onClick={() => marcarPresenca(t, "falta")}
                            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                              t.presenca === "falta"
                                ? "border-red-600 bg-red-600 text-white"
                                : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                            } disabled:opacity-50`}
                          >
                            Falta
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <p className="text-sm text-zinc-500">Nenhum jogo encontrado.</p>
            )}
          </section>

          {/* Advertências ativas */}
          <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-700">
              Advertências ativas ({dados.advertenciasAtivas.length})
            </h2>

            {dados.advertenciasAtivas.length === 0 ? (
              <p className="text-sm text-zinc-500">
                Nenhuma advertência ativa no grupo.
              </p>
            ) : (
              <ul className="divide-y divide-zinc-100">
                {dados.advertenciasAtivas.map((adv) => (
                  <li
                    key={adv.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div>
                      <p className="text-sm font-semibold text-zinc-900">
                        {adv.apelido}
                      </p>
                      <p className="text-xs text-zinc-500">{adv.motivo}</p>
                    </div>
                    {dados.permissoes.podeGerenciarAdm && (
                      <button
                        type="button"
                        disabled={salvandoId === adv.id}
                        onClick={() => revogarAdvertencia(adv)}
                        className="rounded-lg border border-zinc-300 px-3 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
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
                  className="border-t border-zinc-100 pt-4 space-y-2.5"
                >
                  <p className="text-xs font-semibold text-zinc-700">
                    Aplicar advertência manual (ADM)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <select
                      required
                      value={membroAdvId}
                      onChange={(e) => setMembroAdvId(e.target.value)}
                      className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs"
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
                      className="min-w-[200px] flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-xs outline-none focus:border-emerald-600"
                    />
                    <button
                      type="submit"
                      disabled={aplicandoAdv}
                      className="rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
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
