"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppLoader } from "@/src/components/AppLoader";
import {
  PLANOS_LABEL,
  type PlanoGrupo,
} from "@/src/domain/mensagens-catalogo";
import {
  formatarDiaSemana,
  type GrupoConfigDados,
} from "@/src/schemas/grupos";
import {
  GRUPO_FORM_INICIAL,
  GrupoDadosFields,
  type GrupoFormValores,
} from "@/src/components/GrupoDadosFields";

interface GrupoResumo {
  id: string;
  nome: string;
  codigo_convite: string;
  fuso: string;
  config: GrupoConfigDados;
  ativos: number;
  pendentes: number;
}

export default function SuperadminGruposPage() {
  const [grupos, setGrupos] = useState<GrupoResumo[]>([]);
  const [novoGrupo, setNovoGrupo] =
    useState<GrupoFormValores>(GRUPO_FORM_INICIAL);
  const [mostrarCamposExtrasCriacao, setMostrarCamposExtrasCriacao] =
    useState(false);

  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [formEdicao, setFormEdicao] =
    useState<GrupoFormValores>(GRUPO_FORM_INICIAL);
  const [salvandoEdicao, setSalvandoEdicao] = useState(false);
  const [alterandoPlanoId, setAlterandoPlanoId] = useState<string | null>(null);

  const [carregando, setCarregando] = useState(true);
  const [criando, setCriando] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  async function carregar() {
    try {
      const res = await fetch("/api/superadmin/grupos");
      const data = await res.json();
      if (res.ok) {
        setGrupos(data.grupos ?? []);
      } else {
        setErro(data.erro || "Erro ao carregar grupos.");
      }
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    let ativo = true;
    fetch("/api/superadmin/grupos")
      .then(async (res) => {
        const data = await res.json();
        if (!ativo) return;
        if (res.ok) {
          setGrupos(data.grupos ?? []);
        } else {
          setErro(data.erro || "Erro ao carregar grupos.");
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
  }, []);

  async function criarGrupo(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setMensagem(null);
    setCriando(true);

    try {
      const res = await fetch("/api/grupos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(novoGrupo),
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível criar o grupo.");
        return;
      }
      setNovoGrupo(GRUPO_FORM_INICIAL);
      setMostrarCamposExtrasCriacao(false);
      setMensagem(`Grupo "${data.grupo.nome}" criado com sucesso!`);
      await carregar();
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setCriando(false);
    }
  }

  async function alterarPlanoGrupo(grupoId: string, novoPlano: PlanoGrupo) {
    setErro(null);
    setMensagem(null);
    setAlterandoPlanoId(grupoId);
    try {
      const res = await fetch(`/api/superadmin/grupos/${grupoId}/plano`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plano: novoPlano }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível alterar o plano do grupo.");
        return;
      }
      setGrupos((prev) =>
        prev.map((g) =>
          g.id === grupoId
            ? { ...g, config: { ...g.config, plano: novoPlano } }
            : g,
        ),
      );
      setMensagem(`Plano atualizado para ${PLANOS_LABEL[novoPlano]}!`);
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setAlterandoPlanoId(null);
    }
  }

  function iniciarEdicao(g: GrupoResumo) {
    setErro(null);
    setMensagem(null);
    setEditandoId(g.id);
    setFormEdicao({
      nome: g.nome,
      chave_pix: g.config?.chave_pix ?? "",
      dia_jogo: g.config?.dia_jogo ?? null,
      hora_jogo: g.config?.hora_jogo ?? "",
      local_nome: g.config?.local_nome ?? "",
      local_url: g.config?.local_url ?? "",
      local_lat: g.config?.local_lat ?? null,
      local_lng: g.config?.local_lng ?? null,
    });
  }

  function cancelarEdicao() {
    setEditandoId(null);
    setFormEdicao(GRUPO_FORM_INICIAL);
  }

  async function salvarEdicao(e: React.FormEvent, grupoId: string) {
    e.preventDefault();
    setErro(null);
    setMensagem(null);
    setSalvandoEdicao(true);

    try {
      const res = await fetch(`/api/grupos/${grupoId}/config`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formEdicao),
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível salvar os dados do grupo.");
        return;
      }

      setEditandoId(null);
      setMensagem(`Dados do grupo "${data.grupo.nome}" atualizados!`);
      await carregar();
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setSalvandoEdicao(false);
    }
  }

  async function copiarTexto(texto: string, aviso: string) {
    await navigator.clipboard.writeText(texto);
    setErro(null);
    setMensagem(aviso);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#1a1a2e]">
          Grupos
        </h1>
        <p className="mt-1 text-sm text-[#5a6270]">
          Crie grupos e gerencie nome, chave Pix, dia/horário e local dos jogos.
        </p>
      </div>

      <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold tracking-tight text-[#1a1a2e]">
            Criar novo grupo
          </h2>
          <button
            type="button"
            onClick={() => setMostrarCamposExtrasCriacao((v) => !v)}
            className="text-xs font-bold text-[#0066e6] hover:underline"
          >
            {mostrarCamposExtrasCriacao
              ? "Ocultar dados opcionais"
              : "Informar Pix, horário e local agora"}
          </button>
        </div>

        <form onSubmit={criarGrupo} className="mt-3 space-y-3">
          {mostrarCamposExtrasCriacao ? (
            <>
              <GrupoDadosFields
                valores={novoGrupo}
                onChange={setNovoGrupo}
                disabled={criando}
                idPrefixo="novo-grupo"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={criando}
                  className="rounded-xl bg-[#0066e6] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60"
                >
                  {criando ? "Criando..." : "Criar grupo"}
                </button>
              </div>
            </>
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                required
                minLength={2}
                maxLength={100}
                placeholder="Nome do grupo (ex.: Futebol de Segunda)"
                value={novoGrupo.nome}
                onChange={(e) =>
                  setNovoGrupo({ ...novoGrupo, nome: e.target.value })
                }
                className="min-w-0 flex-1 rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#1a1a2e] outline-none transition focus:border-[#0066e6] focus:bg-white"
              />
              <button
                type="submit"
                disabled={criando}
                className="rounded-xl bg-[#0066e6] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60"
              >
                {criando ? "Criando..." : "Criar grupo"}
              </button>
            </div>
          )}
        </form>
      </section>

      {mensagem && (
        <div className="rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] px-3.5 py-2.5 text-sm font-semibold text-[#0066e6]">
          {mensagem}
        </div>
      )}
      {erro && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
          {erro}
        </div>
      )}

      <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5">
        {carregando ? (
          <AppLoader mensagem="Carregando grupos..." />
        ) : grupos.length === 0 ? (
          <p className="rounded-xl bg-[#f4f7fc] p-4 text-center text-sm text-[#5a6270]">
            Nenhum grupo cadastrado.
          </p>
        ) : (
          <ul className="divide-y divide-[#f1f5f9]">
            {grupos.map((g) => {
              const emEdicao = editandoId === g.id;
              const diaTexto = formatarDiaSemana(g.config?.dia_jogo ?? null);
              const horarioTexto = [
                diaTexto,
                g.config?.hora_jogo ? `às ${g.config.hora_jogo}` : null,
              ]
                .filter(Boolean)
                .join(" ");

              return (
                <li key={g.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold text-[#1a1a2e]">{g.nome}</p>
                        <select
                          aria-label={`Plano do grupo ${g.nome}`}
                          value={g.config?.plano ?? "pro"}
                          disabled={alterandoPlanoId === g.id}
                          onChange={(e) =>
                            void alterarPlanoGrupo(
                              g.id,
                              e.target.value as PlanoGrupo,
                            )
                          }
                          className="rounded-full border border-[#bfdbfe] bg-[#e8f4ff] px-2.5 py-0.5 text-[11px] font-bold text-[#0066e6] outline-none focus:border-[#0066e6] disabled:opacity-60"
                        >
                          <option value="free">Plano Free</option>
                          <option value="basic">Plano Basic</option>
                          <option value="pro">Plano Pro</option>
                          <option value="ultra">Plano Ultra</option>
                        </select>
                      </div>
                      <p className="text-xs text-[#5a6270]">
                        {g.ativos} ativo(s) · {g.pendentes} pendente(s) ·
                        Convite:{" "}
                        <code className="break-all rounded bg-[#f4f7fc] px-1.5 py-0.5 text-[#1a1a2e]">
                          /cadastro/{g.codigo_convite}
                        </code>
                      </p>

                      {(horarioTexto ||
                        g.config?.chave_pix ||
                        g.config?.local_nome ||
                        g.config?.local_url) && (
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-[#5a6270]">
                          {horarioTexto && (
                            <span>
                              <strong className="font-semibold text-[#1a1a2e]">
                                Jogo:
                              </strong>{" "}
                              {horarioTexto}
                            </span>
                          )}
                          {g.config?.chave_pix && (
                            <span className="inline-flex max-w-full flex-wrap items-center gap-1.5">
                              <strong className="font-semibold text-[#1a1a2e]">
                                Pix:
                              </strong>{" "}
                              <code className="break-all rounded bg-[#f4f7fc] px-1.5 py-0.5 text-[#1a1a2e]">
                                {g.config.chave_pix}
                              </code>
                              <button
                                type="button"
                                onClick={() =>
                                  copiarTexto(
                                    g.config.chave_pix,
                                    "Chave Pix copiada!",
                                  )
                                }
                                className="shrink-0 font-bold text-[#0066e6] hover:underline"
                              >
                                Copiar
                              </button>
                            </span>
                          )}
                          {(g.config?.local_nome || g.config?.local_url) && (
                            <span className="inline-flex max-w-full flex-wrap items-center gap-1.5">
                              <strong className="font-semibold text-[#1a1a2e]">
                                Local:
                              </strong>{" "}
                              <span className="break-words">
                                {g.config?.local_nome || "Localização cadastrada"}
                              </span>
                              {g.config?.local_url && (
                                <a
                                  href={g.config.local_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="tap-target shrink-0 font-bold text-[#0066e6] hover:underline"
                                >
                                  Ver no mapa ↗
                                </a>
                              )}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          emEdicao ? cancelarEdicao() : iniciarEdicao(g)
                        }
                        className="inline-flex min-h-11 items-center rounded-xl border border-[#e2e8f0] bg-white px-3.5 py-2 text-xs font-semibold text-[#1a1a2e] transition hover:bg-[#f4f7fc]"
                      >
                        {emEdicao ? "Fechar edição" : "Editar dados"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          copiarTexto(
                            `${window.location.origin}/cadastro/${g.codigo_convite}`,
                            "Link de convite copiado!",
                          )
                        }
                        className="inline-flex min-h-11 items-center rounded-xl border border-[#e2e8f0] bg-white px-3.5 py-2 text-xs font-semibold text-[#1a1a2e] transition hover:bg-[#f4f7fc]"
                      >
                        Copiar link
                      </button>
                      <Link
                        href={`/gestao/pendentes?grupoId=${g.id}`}
                        className="inline-flex min-h-11 items-center rounded-xl bg-[#0066e6] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd]"
                      >
                        Pendentes ({g.pendentes})
                      </Link>
                    </div>
                  </div>

                  {emEdicao && (
                    <form
                      onSubmit={(e) => salvarEdicao(e, g.id)}
                      className="mt-4 space-y-4 rounded-2xl border border-[#e2e8f0] bg-[#f4f7fc] p-4"
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold text-[#1a1a2e]">
                          Editar dados do grupo
                        </h3>
                      </div>

                      <GrupoDadosFields
                        valores={formEdicao}
                        onChange={setFormEdicao}
                        disabled={salvandoEdicao}
                        idPrefixo={`editar-${g.id}`}
                      />

                      <div className="flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          onClick={cancelarEdicao}
                          disabled={salvandoEdicao}
                          className="rounded-xl border border-[#cbd5e1] bg-white px-3.5 py-2 text-xs font-semibold text-[#5a6270] transition hover:bg-[#f8fafc] disabled:opacity-60"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={salvandoEdicao}
                          className="rounded-xl bg-[#0066e6] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60"
                        >
                          {salvandoEdicao ? "Salvando..." : "Salvar alterações"}
                        </button>
                      </div>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
