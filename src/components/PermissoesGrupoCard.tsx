"use client";

import { useEffect, useState } from "react";
import { ChevronDown, ChevronRight, Lock, RotateCcw } from "lucide-react";
import { AppLoader } from "@/src/components/AppLoader";
import { useGrupos } from "@/src/components/GruposProvider";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";
import {
  CATALOGO_PERMISSOES_GESTAO,
  CATALOGO_PERMISSOES_JOGADOR,
  PRESETS_FISCAL,
  aplicarPresetFiscal,
  criarPermissoesPadrao,
  type ChavePermissaoGestao,
  type ChavePermissaoJogador,
  type IdPresetFiscal,
  type PermissoesGrupoConfig,
} from "@/src/domain/permissoes";

type AbaPermissao = "adm" | "fiscal" | "jogador";

interface Props {
  grupoId: string;
  onSucesso: (msg: string) => void;
  onErro: (msg: string) => void;
}

export function PermissoesGrupoCard({ grupoId, onSucesso, onErro }: Props) {
  const { recarregarGrupos } = useGrupos();
  const [grupoCarregadoId, setGrupoCarregadoId] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [permissoes, setPermissoes] = useState<PermissoesGrupoConfig>(
    criarPermissoesPadrao,
  );
  const [podeEditarAdm, setPodeEditarAdm] = useState(false);
  const [podeEditarFiscal, setPodeEditarFiscal] = useState(false);
  const [podeEditarJogador, setPodeEditarJogador] = useState(false);
  const [aba, setAba] = useState<AbaPermissao>("fiscal");
  const [abertos, setAbertos] = useState<Record<string, boolean>>({
    lista: true,
    sorteio_partidas: true,
    financeiro: false,
    membros_presenca: false,
    config: false,
    jog_nav: true,
    jog_inicio: true,
  });

  useEffect(() => {
    if (!grupoId) return;
    let cancelado = false;

    fetch(`/api/grupos/${grupoId}/permissoes`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (cancelado) return;
        if (!res.ok) {
          onErro(data.erro || "Erro ao carregar permissões.");
          return;
        }
        setPermissoes(data.permissoes);
        setPodeEditarAdm(Boolean(data.podeEditarAdm));
        setPodeEditarFiscal(Boolean(data.podeEditarFiscal));
        setPodeEditarJogador(Boolean(data.podeEditarJogador));
        if (data.podeEditarAdm) setAba("adm");
        else if (data.podeEditarFiscal) setAba("fiscal");
        else if (data.podeEditarJogador) setAba("jogador");
        setGrupoCarregadoId(grupoId);
      })
      .catch(() => {
        if (!cancelado) onErro("Erro de conexão ao carregar permissões.");
      });

    return () => {
      cancelado = true;
    };
  }, [grupoId, onErro]);

  const carregando = Boolean(grupoId) && grupoCarregadoId !== grupoId;

  const abasDisponiveis: Array<{ id: AbaPermissao; label: string }> = [
    ...(podeEditarAdm ? [{ id: "adm" as const, label: "ADM" }] : []),
    ...(podeEditarFiscal ? [{ id: "fiscal" as const, label: "Fiscal" }] : []),
    ...(podeEditarJogador
      ? [{ id: "jogador" as const, label: "Jogador" }]
      : []),
  ];

  const abaEfetiva = abasDisponiveis.some((a) => a.id === aba)
    ? aba
    : (abasDisponiveis[0]?.id ?? "jogador");

  function toggleGestao(key: ChavePermissaoGestao) {
    if (abaEfetiva !== "adm" && abaEfetiva !== "fiscal") return;
    if (abaEfetiva === "fiscal" && !permissoes.adm[key]) return;
    setPermissoes((prev) => ({
      ...prev,
      [abaEfetiva]: {
        ...prev[abaEfetiva],
        [key]: !prev[abaEfetiva][key],
      },
    }));
  }

  function aplicarPerfilFiscalRapido(presetId: IdPresetFiscal) {
    setPermissoes((prev) => ({
      ...prev,
      fiscal: aplicarPresetFiscal(prev.adm, presetId),
    }));
  }

  function toggleJogador(key: ChavePermissaoJogador) {
    setPermissoes((prev) => ({
      ...prev,
      jogador: {
        ...prev.jogador,
        [key]: !prev.jogador[key],
      },
    }));
  }

  async function salvar(restaurarPadrao = false) {
    setSalvando(true);
    try {
      const payload = restaurarPadrao
        ? { restaurarPadrao: true }
        : {
            ...(podeEditarAdm ? { adm: permissoes.adm } : {}),
            ...(podeEditarFiscal ? { fiscal: permissoes.fiscal } : {}),
            ...(podeEditarJogador ? { jogador: permissoes.jogador } : {}),
          };

      const res = await fetch(`/api/grupos/${grupoId}/permissoes`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        onErro(data.erro || "Não foi possível salvar as permissões.");
        return;
      }
      setPermissoes(data.permissoes);
      await recarregarGrupos();
      onSucesso(
        restaurarPadrao
          ? "Permissões restauradas para o padrão!"
          : "Permissões salvas com sucesso!",
      );
    } catch {
      onErro("Erro de conexão ao salvar permissões.");
    } finally {
      setSalvando(false);
    }
  }

  if (carregando) {
    return <AppLoader mensagem="Carregando permissões..." />;
  }

  if (abasDisponiveis.length === 0) {
    return (
      <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5 text-sm text-[#5a6270] dark:border-[#1c3259] dark:bg-[#07152e] dark:text-[#94a3b8]">
        Você não possui permissão para editar regras de acesso neste grupo.
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <div className="rounded-2xl border border-[#e2e8f0] bg-white p-3 dark:border-[#1c3259] dark:bg-[#07152e]">
        <p className="mb-2 px-1 text-[11px] font-bold tracking-wider text-[#0066e6] uppercase dark:text-[#7fb3ff]">
          Editando regras de:
        </p>
        <div
          className="grid gap-1.5"
          style={{
            gridTemplateColumns: `repeat(${abasDisponiveis.length}, minmax(0, 1fr))`,
          }}
        >
          {abasDisponiveis.map((item) => {
            const ativo = item.id === abaEfetiva;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setAba(item.id)}
                className={`rounded-xl py-2 text-xs font-extrabold transition ${
                  ativo
                    ? "bg-[#0066e6] text-white shadow-xs"
                    : "bg-[#f1f5f9] text-[#475569] hover:text-[#1a1a2e] dark:bg-[#0b1d3d] dark:text-[#94a3b8] dark:hover:text-white"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {abaEfetiva !== "jogador" ? (
        <div className="space-y-2.5">
          {abaEfetiva === "fiscal" && (
            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-3.5 dark:border-[#1c3259] dark:bg-[#07152e]">
              <p className="text-[11px] font-bold tracking-wider text-[#0066e6] uppercase dark:text-[#7fb3ff]">
                Perfis rápidos para Fiscal (1 toque)
              </p>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {PRESETS_FISCAL.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => aplicarPerfilFiscalRapido(preset.id)}
                    className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 text-left transition hover:border-[#0066e6]/50 hover:bg-[#e8f4ff]/50 dark:border-[#1c3259] dark:bg-[#0a1c3d] dark:hover:border-[#38c6ff]/50"
                  >
                    <p className="text-xs font-bold text-[#1a1a2e] dark:text-white">
                      {preset.label}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-[#5a6270] dark:text-[#94a3b8]">
                      {preset.descricao}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
          {CATALOGO_PERMISSOES_GESTAO.map((grupo) => {
            const aberto = Boolean(abertos[grupo.id]);
            const ativosCount = grupo.itens.filter((it) =>
              abaEfetiva === "fiscal"
                ? Boolean(permissoes.adm[it.key] && permissoes.fiscal[it.key])
                : Boolean(permissoes.adm[it.key]),
            ).length;

            return (
              <div
                key={grupo.id}
                className="overflow-hidden rounded-2xl border border-[#e2e8f0] bg-white dark:border-[#1c3259] dark:bg-[#07152e]"
              >
                <button
                  type="button"
                  onClick={() =>
                    setAbertos((prev) => ({
                      ...prev,
                      [grupo.id]: !aberto,
                    }))
                  }
                  className="flex w-full items-center justify-between px-4 py-3 text-left transition hover:bg-[#f8fafc] dark:hover:bg-[#0a1c3d]"
                >
                  <span className="flex items-center gap-2 text-xs font-extrabold text-[#1a1a2e] dark:text-white">
                    {aberto ? (
                      <ChevronDown size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} />
                    ) : (
                      <ChevronRight size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} />
                    )}
                    {grupo.titulo}
                  </span>
                  <span className="rounded-full bg-[#e8f4ff] px-2.5 py-0.5 text-[11px] font-bold text-[#0066e6] dark:bg-[#0d2147] dark:text-[#7fb3ff]">
                    {ativosCount}/{grupo.itens.length}
                  </span>
                </button>

                {aberto && (
                  <div className="divide-y divide-[#e2e8f0] border-t border-[#e2e8f0] dark:divide-[#132544] dark:border-[#132544]">
                    {grupo.itens.map((item) => {
                      const bloqueadoPeloSuperadmin =
                        abaEfetiva === "fiscal" && !permissoes.adm[item.key];
                      const ligado = bloqueadoPeloSuperadmin
                        ? false
                        : Boolean(permissoes[abaEfetiva][item.key]);

                      return (
                        <div
                          key={item.key}
                          className={`flex items-center justify-between gap-3 px-4 py-2.5 ${
                            bloqueadoPeloSuperadmin ? "opacity-60" : ""
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-[#1a1a2e] dark:text-[#e2e8f0]">
                              {item.label}
                            </p>
                            {bloqueadoPeloSuperadmin && (
                              <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                                <Lock size={11} strokeWidth={ICON_STROKE} />
                                Bloqueado pelo Superadmin no ADM
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={ligado}
                            aria-label={item.label}
                            disabled={bloqueadoPeloSuperadmin}
                            onClick={() => toggleGestao(item.key)}
                            className={`relative h-6 w-11 shrink-0 rounded-full p-0.5 transition ${
                              ligado
                                ? "bg-[#0066e6]"
                                : "bg-[#cbd5e1] dark:bg-[#1b2e52]"
                            } ${
                              bloqueadoPeloSuperadmin
                                ? "cursor-not-allowed"
                                : "cursor-pointer"
                            }`}
                          >
                            <span
                              className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                                ligado ? "translate-x-5" : "translate-x-0"
                              }`}
                            />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2.5">
          {CATALOGO_PERMISSOES_JOGADOR.map((grupo) => {
            const aberto = Boolean(abertos[grupo.id]);
            const ativosCount = grupo.itens.filter((it) =>
              Boolean(permissoes.jogador[it.key]),
            ).length;

            return (
              <div
                key={grupo.id}
                className="overflow-hidden rounded-2xl border border-[#e2e8f0] bg-white dark:border-[#1c3259] dark:bg-[#07152e]"
              >
                <button
                  type="button"
                  onClick={() =>
                    setAbertos((prev) => ({
                      ...prev,
                      [grupo.id]: !aberto,
                    }))
                  }
                  className="flex w-full items-center justify-between px-4 py-3 text-left transition hover:bg-[#f8fafc] dark:hover:bg-[#0a1c3d]"
                >
                  <span className="flex items-center gap-2 text-xs font-extrabold text-[#1a1a2e] dark:text-white">
                    {aberto ? (
                      <ChevronDown size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} />
                    ) : (
                      <ChevronRight size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} />
                    )}
                    {grupo.titulo}
                  </span>
                  <span className="rounded-full bg-[#e8f4ff] px-2.5 py-0.5 text-[11px] font-bold text-[#0066e6] dark:bg-[#0d2147] dark:text-[#7fb3ff]">
                    {ativosCount}/{grupo.itens.length}
                  </span>
                </button>

                {aberto && (
                  <div className="divide-y divide-[#e2e8f0] border-t border-[#e2e8f0] dark:divide-[#132544] dark:border-[#132544]">
                    {grupo.itens.map((item) => {
                      const ligado = Boolean(permissoes.jogador[item.key]);
                      return (
                        <div
                          key={item.key}
                          className="flex items-center justify-between gap-3 px-4 py-2.5"
                        >
                          <p className="min-w-0 text-xs font-medium text-[#1a1a2e] dark:text-[#e2e8f0]">
                            {item.label}
                          </p>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={ligado}
                            aria-label={item.label}
                            onClick={() => toggleJogador(item.key)}
                            className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full p-0.5 transition ${
                              ligado
                                ? "bg-[#0066e6]"
                                : "bg-[#cbd5e1] dark:bg-[#1b2e52]"
                            }`}
                          >
                            <span
                              className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                                ligado ? "translate-x-5" : "translate-x-0"
                              }`}
                            />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="flex flex-col gap-2 pt-1 sm:flex-row">
        <button
          type="button"
          disabled={salvando}
          onClick={() => void salvar(true)}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#cbd5e1] bg-white px-4 py-2.5 text-xs font-bold text-[#334155] transition hover:bg-[#f8fafc] disabled:opacity-60 dark:border-[#1e3764] dark:bg-[#081733] dark:text-[#cbd5e1] dark:hover:bg-[#0c2147]"
        >
          <RotateCcw size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} />
          Restabelecer padrão
        </button>
        <button
          type="button"
          disabled={salvando}
          onClick={() => void salvar(false)}
          className="flex-1 rounded-xl bg-[#0066e6] px-4 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#0055c4] disabled:opacity-60"
        >
          {salvando ? "Salvando..." : "Salvar permissões"}
        </button>
      </div>
    </section>
  );
}
