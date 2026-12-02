"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { corHexEhClara, type CorColete } from "@/src/domain/coletes";
import { type GrupoConfigDados } from "@/src/schemas/grupos";
import {
  GRUPO_FORM_INICIAL,
  GrupoDadosFields,
  type GrupoFormValores,
} from "@/src/components/GrupoDadosFields";

interface GrupoItem {
  id: string;
  nome: string;
  papel_adm: boolean;
  config?: GrupoConfigDados;
}

const CORES_SUGERIDAS = [
  "#eab308",
  "#dc2626",
  "#18181b",
  "#2563eb",
  "#ea580c",
  "#16a34a",
  "#ffffff",
  "#7c3aed",
  "#db2777",
  "#06b6d4",
];

export function ConfiguracoesGrupoClient() {
  const searchParams = useSearchParams();
  const grupoParam = searchParams.get("grupoId");

  const [grupos, setGrupos] = useState<GrupoItem[]>([]);
  const [grupoId, setGrupoId] = useState<string>(grupoParam ?? "");
  const [grupoCarregadoId, setGrupoCarregadoId] = useState<string>("");
  const [form, setForm] = useState<GrupoFormValores>(GRUPO_FORM_INICIAL);
  const [podeEditar, setPodeEditar] = useState(false);

  // Coletes / cores dos times
  const [coletes, setColetes] = useState<CorColete[]>([]);
  const [podeGerenciarColetes, setPodeGerenciarColetes] = useState(false);
  const [podeExcluirColetes, setPodeExcluirColetes] = useState(false);

  const [novoNome, setNovoNome] = useState("");
  const [novaCorHex, setNovaCorHex] = useState("#2563eb");
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editNome, setEditNome] = useState("");
  const [editCorHex, setEditCorHex] = useState("#2563eb");
  const [editAtivo, setEditAtivo] = useState(true);
  const [salvandoColete, setSalvandoColete] = useState(false);
  const [msgColete, setMsgColete] = useState<string | null>(null);
  const [erroColete, setErroColete] = useState<string | null>(null);

  const [carregandoGrupos, setCarregandoGrupos] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregandoConfig = Boolean(grupoId) && grupoCarregadoId !== grupoId;

  useEffect(() => {
    let ativo = true;
    fetch("/api/grupos")
      .then((r) => r.json())
      .then((data) => {
        if (!ativo) return;
        const lista: GrupoItem[] = data.grupos ?? [];
        setGrupos(lista);
        setGrupoId((atual) => {
          if (atual && lista.some((g) => g.id === atual)) return atual;
          return lista[0]?.id ?? "";
        });
      })
      .catch(() => {
        if (ativo) setErro("Erro ao carregar grupos.");
      })
      .finally(() => {
        if (ativo) setCarregandoGrupos(false);
      });

    return () => {
      ativo = false;
    };
  }, []);

  useEffect(() => {
    if (!grupoId) return;
    let ativo = true;

    fetch(`/api/grupos/${grupoId}/config`)
      .then(async (res) => {
        const data = await res.json();
        if (!ativo) return;
        if (!res.ok) {
          setErro(data.erro || "Erro ao carregar dados do grupo.");
          return;
        }
        const g = data.grupo;
        setForm({
          nome: g.nome ?? "",
          chave_pix: g.config?.chave_pix ?? "",
          dia_jogo: g.config?.dia_jogo ?? null,
          hora_jogo: g.config?.hora_jogo ?? "",
          local_nome: g.config?.local_nome ?? "",
          local_url: g.config?.local_url ?? "",
          local_lat: g.config?.local_lat ?? null,
          local_lng: g.config?.local_lng ?? null,
          tempo_partida_minutos: g.config?.tempo_partida_minutos ?? 10,
          limite_gols:
            g.config?.limite_gols === undefined ? 2 : g.config.limite_gols,
          regra_empate: g.config?.regra_empate ?? "sai_quem_estava_ganhando",
        });
        setPodeEditar(Boolean(data.permissoes?.podeEditar));
        setPodeGerenciarColetes(
          Boolean(data.permissoes?.podeGerenciarColetes),
        );
        setPodeExcluirColetes(Boolean(data.permissoes?.podeExcluirColetes));
        setColetes(Array.isArray(data.coletes) ? data.coletes : []);
        setEditandoId(null);
        setMsgColete(null);
        setErroColete(null);
      })
      .catch(() => {
        if (ativo) setErro("Erro de conexão.");
      })
      .finally(() => {
        if (ativo) setGrupoCarregadoId(grupoId);
      });

    return () => {
      ativo = false;
    };
  }, [grupoId]);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!grupoId || !podeEditar) return;

    setErro(null);
    setMensagem(null);
    setSalvando(true);

    try {
      const res = await fetch(`/api/grupos/${grupoId}/config`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível salvar os dados do grupo.");
        return;
      }

      setGrupos((prev) =>
        prev.map((g) =>
          g.id === grupoId ? { ...g, nome: data.grupo.nome } : g,
        ),
      );
      setMensagem("Dados do grupo atualizados com sucesso!");
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setSalvando(false);
    }
  }

  async function adicionarColete(e: React.FormEvent) {
    e.preventDefault();
    if (!grupoId || !podeGerenciarColetes) return;
    const nomeLimpo = novoNome.trim();
    if (nomeLimpo.length < 2) {
      setErroColete("Informe o nome da cor (mínimo 2 caracteres).");
      return;
    }

    setErroColete(null);
    setMsgColete(null);
    setSalvandoColete(true);

    try {
      const res = await fetch(`/api/grupos/${grupoId}/coletes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome: nomeLimpo,
          cor_hex: novaCorHex,
          ativo: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErroColete(data.erro || "Não foi possível adicionar a cor.");
        return;
      }
      setColetes(data.coletes ?? []);
      setNovoNome("");
      setMsgColete(`Cor "${nomeLimpo}" cadastrada com sucesso!`);
    } catch {
      setErroColete("Erro de conexão.");
    } finally {
      setSalvandoColete(false);
    }
  }

  function iniciarEdicaoColete(c: CorColete) {
    setErroColete(null);
    setMsgColete(null);
    setEditandoId(c.id);
    setEditNome(c.nome);
    setEditCorHex(c.cor_hex);
    setEditAtivo(c.ativo);
  }

  async function salvarEdicaoColete(
    id: string,
    payload: { nome: string; cor_hex: string; ativo: boolean },
  ) {
    if (!grupoId || !podeGerenciarColetes) return;
    setErroColete(null);
    setMsgColete(null);
    setSalvandoColete(true);

    try {
      const res = await fetch(`/api/grupos/${grupoId}/coletes`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...payload }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErroColete(data.erro || "Não foi possível atualizar a cor.");
        return;
      }
      setColetes(data.coletes ?? []);
      setEditandoId(null);
      setMsgColete("Cadastro de cor atualizado!");
    } catch {
      setErroColete("Erro de conexão.");
    } finally {
      setSalvandoColete(false);
    }
  }

  async function excluirColete(c: CorColete) {
    if (!grupoId || !podeExcluirColetes) return;
    if (!window.confirm(`Excluir a cor "${c.nome}" do cadastro de coletes?`)) {
      return;
    }

    setErroColete(null);
    setMsgColete(null);
    setSalvandoColete(true);

    try {
      const res = await fetch(`/api/grupos/${grupoId}/coletes`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: c.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErroColete(data.erro || "Não foi possível excluir a cor.");
        return;
      }
      setColetes(data.coletes ?? []);
      if (editandoId === c.id) setEditandoId(null);
      setMsgColete(`Cor "${c.nome}" excluída.`);
    } catch {
      setErroColete("Erro de conexão.");
    } finally {
      setSalvandoColete(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#1a1a2e]">
            Configurações do grupo
          </h1>
          <p className="mt-1 text-sm text-[#5a6270]">
            Edite dados do grupo, regras das partidas e as cores de coletes dos
            times.
          </p>
        </div>

        {grupos.length > 1 && (
          <select
            value={grupoId}
            onChange={(e) => {
              setErro(null);
              setMensagem(null);
              setGrupoId(e.target.value);
            }}
            className="w-full rounded-xl border border-[#cbd5e1] bg-white px-3.5 py-2.5 text-sm font-medium text-[#1a1a2e] outline-none focus:border-[#007a38] sm:w-auto"
          >
            {grupos.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nome}
              </option>
            ))}
          </select>
        )}
      </div>

      {mensagem && (
        <div className="rounded-xl border border-[#cfe6dc] bg-[#e8f4ee] px-3.5 py-2.5 text-sm font-semibold text-[#007a38]">
          {mensagem}
        </div>
      )}
      {erro && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
          {erro}
        </div>
      )}

      <section className="rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:p-5">
        {carregandoGrupos || carregandoConfig ? (
          <p className="text-sm text-[#5a6270]">Carregando...</p>
        ) : !grupoId ? (
          <p className="text-sm text-[#5a6270]">Nenhum grupo disponível.</p>
        ) : (
          <form onSubmit={salvar} className="space-y-4">
            {!podeEditar && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
                Apenas administradores do grupo podem alterar os dados gerais.
                Como fiscal, você pode incluir e editar cores de coletes abaixo.
              </p>
            )}

            <GrupoDadosFields
              valores={form}
              onChange={setForm}
              disabled={!podeEditar || salvando}
              idPrefixo="gestao-config"
            />

            {form.local_url && (
              <div className="text-xs">
                <a
                  href={form.local_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-[#007a38] hover:underline"
                >
                  Abrir link da localização em nova aba ↗
                </a>
              </div>
            )}

            {podeEditar && (
              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={salvando}
                  className="w-full rounded-xl bg-[#007a38] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#00602c] disabled:opacity-60 sm:w-auto"
                >
                  {salvando ? "Salvando..." : "Salvar configurações"}
                </button>
              </div>
            )}
          </form>
        )}
      </section>

      {/* Seção de cadastro de cores de coletes (ADM e FISCAL incluem/editam; apenas ADM exclui) */}
      {!carregandoGrupos && !carregandoConfig && grupoId && (
        <section className="space-y-4 rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:p-5">
          <div>
            <h2 className="text-base font-extrabold tracking-tight text-[#1a1a2e]">
              Cores de coletes (nomes dos times)
            </h2>
            <p className="mt-0.5 text-xs text-[#5a6270]">
              Cadastre as cores disponíveis para selecionar antes de iniciar uma
              partida.{" "}
              {podeExcluirColetes
                ? "ADM pode incluir, alterar e excluir."
                : "ADM e Fiscal podem incluir e alterar; exclusão apenas por ADM."}
            </p>
          </div>

          {msgColete && (
            <div className="rounded-xl border border-[#cfe6dc] bg-[#e8f4ee] px-3.5 py-2 text-xs font-semibold text-[#007a38]">
              {msgColete}
            </div>
          )}
          {erroColete && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700">
              {erroColete}
            </div>
          )}

          {/* Formulário para incluir nova cor */}
          {podeGerenciarColetes && (
            <form
              onSubmit={adicionarColete}
              className="space-y-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3.5"
            >
              <p className="text-xs font-bold text-[#1a1a2e]">
                Incluir nova cor de colete
              </p>
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <div className="flex flex-1 items-center gap-2">
                  <input
                    type="color"
                    aria-label="Selecionar cor"
                    value={novaCorHex}
                    onChange={(e) => setNovaCorHex(e.target.value)}
                    disabled={salvandoColete}
                    className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-[#cbd5e1] bg-white p-1"
                  />
                  <input
                    type="text"
                    placeholder="Ex.: Branco, Roxo, Rosa..."
                    maxLength={30}
                    value={novoNome}
                    onChange={(e) => setNovoNome(e.target.value)}
                    disabled={salvandoColete}
                    className="h-10 min-w-0 flex-1 rounded-xl border border-[#cbd5e1] bg-white px-3 text-sm text-[#1a1a2e] outline-none focus:border-[#007a38]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={salvandoColete || novoNome.trim().length < 2}
                  className="h-10 w-full shrink-0 rounded-xl bg-[#007a38] px-4 text-xs font-bold text-white shadow-sm transition hover:bg-[#00602c] disabled:opacity-50 sm:w-auto"
                >
                  + Adicionar cor
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-[#5a6270]">
                  Atalhos:
                </span>
                {CORES_SUGERIDAS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Usar cor ${hex}`}
                    onClick={() => setNovaCorHex(hex)}
                    style={{ backgroundColor: hex }}
                    className={`h-6 w-6 rounded-full border transition ${
                      novaCorHex.toLowerCase() === hex
                        ? "scale-110 border-[#03173d] ring-2 ring-[#007a38]/40"
                        : "border-[#cbd5e1]"
                    }`}
                  />
                ))}
              </div>
            </form>
          )}

          {/* Lista de cores cadastradas */}
          {coletes.length === 0 ? (
            <p className="text-xs text-[#5a6270]">
              Nenhuma cor cadastrada ainda.
            </p>
          ) : (
            <ul className="divide-y divide-[#f1f5f9] rounded-xl border border-[#e2e8f0]">
              {coletes.map((c) => {
                const emEdicao = editandoId === c.id;
                const clara = corHexEhClara(c.cor_hex);

                if (emEdicao) {
                  return (
                    <li
                      key={c.id}
                      className="space-y-3 bg-[#f8fafc] p-3.5"
                    >
                      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                        <div className="flex flex-1 items-center gap-2">
                          <input
                            type="color"
                            aria-label="Editar cor"
                            value={editCorHex}
                            onChange={(e) => setEditCorHex(e.target.value)}
                            disabled={salvandoColete}
                            className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-[#cbd5e1] bg-white p-1"
                          />
                          <input
                            type="text"
                            maxLength={30}
                            value={editNome}
                            onChange={(e) => setEditNome(e.target.value)}
                            disabled={salvandoColete}
                            className="h-10 min-w-0 flex-1 rounded-xl border border-[#cbd5e1] bg-white px-3 text-sm text-[#1a1a2e] outline-none focus:border-[#007a38]"
                          />
                        </div>
                        <label className="flex items-center gap-2 text-xs font-semibold text-[#1a1a2e]">
                          <input
                            type="checkbox"
                            checked={editAtivo}
                            onChange={(e) => setEditAtivo(e.target.checked)}
                            disabled={salvandoColete}
                          />
                          Ativa
                        </label>
                      </div>
                      <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
                        <button
                          type="button"
                          onClick={() => setEditandoId(null)}
                          disabled={salvandoColete}
                          className="h-9 rounded-xl border border-[#cbd5e1] bg-white px-3.5 text-xs font-semibold text-[#5a6270] hover:bg-[#f1f5f9]"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={salvandoColete || editNome.trim().length < 2}
                          onClick={() =>
                            salvarEdicaoColete(c.id, {
                              nome: editNome.trim(),
                              cor_hex: editCorHex,
                              ativo: editAtivo,
                            })
                          }
                          className="h-9 rounded-xl bg-[#007a38] px-4 text-xs font-bold text-white hover:bg-[#00602c] disabled:opacity-50"
                        >
                          Salvar
                        </button>
                      </div>
                    </li>
                  );
                }

                return (
                  <li
                    key={c.id}
                    className="flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        style={{
                          backgroundColor: c.cor_hex,
                          color: clara ? "#1a1a2e" : "#ffffff",
                          borderColor: clara
                            ? "rgba(26,26,46,0.2)"
                            : "transparent",
                        }}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-xs font-extrabold shadow-xs"
                      >
                        {c.nome.slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#1a1a2e]">
                          Time {c.nome}
                        </p>
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            c.ativo
                              ? "bg-[#e8f4ee] text-[#007a38]"
                              : "bg-[#f1f5f9] text-[#5a6270]"
                          }`}
                        >
                          {c.ativo ? "Ativa" : "Inativa"}
                        </span>
                      </div>
                    </div>

                    {podeGerenciarColetes && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={salvandoColete}
                          onClick={() =>
                            salvarEdicaoColete(c.id, {
                              nome: c.nome,
                              cor_hex: c.cor_hex,
                              ativo: !c.ativo,
                            })
                          }
                          className="flex-1 rounded-lg border border-[#cbd5e1] bg-white px-3 py-1.5 text-xs font-semibold text-[#1a1a2e] transition hover:bg-[#f8fafc] sm:flex-none"
                        >
                          {c.ativo ? "Desativar" : "Ativar"}
                        </button>
                        <button
                          type="button"
                          disabled={salvandoColete}
                          onClick={() => iniciarEdicaoColete(c)}
                          className="flex-1 rounded-lg border border-[#cbd5e1] bg-white px-3 py-1.5 text-xs font-semibold text-[#1a1a2e] transition hover:bg-[#f8fafc] sm:flex-none"
                        >
                          Editar
                        </button>
                        {podeExcluirColetes && (
                          <button
                            type="button"
                            disabled={salvandoColete}
                            onClick={() => excluirColete(c)}
                            className="flex-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100 sm:flex-none"
                          >
                            Excluir
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
