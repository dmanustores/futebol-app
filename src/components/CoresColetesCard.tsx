"use client";

import { useEffect, useState } from "react";
import { AppLoader } from "@/src/components/AppLoader";
import { ConfirmDialog } from "@/src/components/ConfirmDialog";
import { corHexEhClara, type CorColete } from "@/src/domain/coletes";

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

interface CoresColetesCardProps {
  grupoId: string;
  podeGerenciar: boolean;
  podeExcluir: boolean;
  coletesIniciais?: CorColete[];
  onColetesAtualizados?: (coletes: CorColete[]) => void;
}

export function CoresColetesCard({
  grupoId,
  podeGerenciar,
  podeExcluir,
  coletesIniciais,
  onColetesAtualizados,
}: CoresColetesCardProps) {
  const [coletesBuscados, setColetesBuscados] = useState<CorColete[] | null>(
    null,
  );
  const [novoNome, setNovoNome] = useState("");
  const [novaCorHex, setNovaCorHex] = useState("#2563eb");
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editNome, setEditNome] = useState("");
  const [editCorHex, setEditCorHex] = useState("#2563eb");
  const [editAtivo, setEditAtivo] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [coleteExcluir, setColeteExcluir] = useState<CorColete | null>(null);

  const coletes = coletesBuscados ?? coletesIniciais ?? [];
  const carregando =
    coletesIniciais === undefined && coletesBuscados === null && erro === null;

  useEffect(() => {
    if (coletesIniciais !== undefined || !grupoId) return;
    let ativo = true;
    fetch(`/api/grupos/${grupoId}/coletes`)
      .then((r) => r.json())
      .then((data) => {
        if (!ativo) return;
        const lista = (data.coletes ?? []) as CorColete[];
        setColetesBuscados(lista);
        onColetesAtualizados?.(lista);
      })
      .catch(() => {
        if (ativo) setErro("Erro ao carregar cores de coletes.");
      });
    return () => {
      ativo = false;
    };
  }, [grupoId, coletesIniciais, onColetesAtualizados]);

  function atualizarLista(lista: CorColete[]) {
    setColetesBuscados(lista);
    onColetesAtualizados?.(lista);
  }

  async function adicionarColete(e: React.FormEvent) {
    e.preventDefault();
    if (!grupoId || !podeGerenciar) return;
    const nomeLimpo = novoNome.trim();
    if (nomeLimpo.length < 2) {
      setErro("Informe o nome da cor (mínimo 2 caracteres).");
      return;
    }

    setErro(null);
    setMsg(null);
    setSalvando(true);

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
        setErro(data.erro || "Não foi possível adicionar a cor.");
        return;
      }
      atualizarLista(data.coletes ?? []);
      setNovoNome("");
      setMsg(`Cor "${nomeLimpo}" cadastrada com sucesso!`);
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setSalvando(false);
    }
  }

  function iniciarEdicao(c: CorColete) {
    setErro(null);
    setMsg(null);
    setEditandoId(c.id);
    setEditNome(c.nome);
    setEditCorHex(c.cor_hex);
    setEditAtivo(c.ativo);
  }

  async function salvarEdicao(
    id: string,
    payload: { nome: string; cor_hex: string; ativo: boolean },
  ) {
    if (!grupoId || !podeGerenciar) return;
    setErro(null);
    setMsg(null);
    setSalvando(true);

    try {
      const res = await fetch(`/api/grupos/${grupoId}/coletes`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...payload }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível atualizar a cor.");
        return;
      }
      atualizarLista(data.coletes ?? []);
      setEditandoId(null);
      setMsg("Cadastro de cor atualizado!");
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setSalvando(false);
    }
  }

  async function executarExcluir(c: CorColete) {
    if (!grupoId || !podeExcluir) return;
    setErro(null);
    setMsg(null);
    setSalvando(true);

    try {
      const res = await fetch(`/api/grupos/${grupoId}/coletes`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: c.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível excluir a cor.");
        return;
      }
      atualizarLista(data.coletes ?? []);
      if (editandoId === c.id) setEditandoId(null);
      setColeteExcluir(null);
      setMsg(`Cor "${c.nome}" excluída.`);
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <section className="space-y-4 rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:p-5">
      <ConfirmDialog
        aberto={Boolean(coleteExcluir)}
        titulo={`Excluir a cor "${coleteExcluir?.nome ?? ""}"?`}
        descricao="Esta cor será removida do cadastro de coletes do grupo."
        labelConfirmar="Sim, excluir cor"
        variante="destrutivo"
        processando={salvando}
        onCancelar={() => setColeteExcluir(null)}
        onConfirmar={() => {
          if (coleteExcluir) return executarExcluir(coleteExcluir);
        }}
      />

      <div>
        <h2 className="text-base font-extrabold tracking-tight text-[#1a1a2e]">
          Cores de coletes (nomes dos times)
        </h2>
        <p className="mt-0.5 text-xs text-[#5a6270]">
          Cadastre as cores disponíveis para selecionar antes de iniciar uma
          partida.{" "}
          {podeExcluir
            ? "ADM pode incluir, alterar e excluir."
            : "ADM e FISCAL podem incluir e alterar; exclusão apenas por ADM."}
        </p>
      </div>

      {msg && (
        <div className="rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] px-3.5 py-2 text-xs font-semibold text-[#0066e6]">
          {msg}
        </div>
      )}
      {erro && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700">
          {erro}
        </div>
      )}

      {podeGerenciar && (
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
                disabled={salvando}
                className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-[#cbd5e1] bg-white p-1"
              />
              <input
                type="text"
                placeholder="Ex.: Branco, Roxo, Rosa..."
                maxLength={30}
                value={novoNome}
                onChange={(e) => setNovoNome(e.target.value)}
                disabled={salvando}
                className="h-10 min-w-0 flex-1 rounded-xl border border-[#cbd5e1] bg-white px-3 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6]"
              />
            </div>
            <button
              type="submit"
              disabled={salvando || novoNome.trim().length < 2}
              className="min-h-11 w-full shrink-0 rounded-xl bg-[#0066e6] px-4 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-50 sm:w-auto"
            >
              + Adicionar cor
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-1 text-xs font-medium text-[#5a6270]">
              Atalhos:
            </span>
            {CORES_SUGERIDAS.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Usar cor ${hex}`}
                onClick={() => setNovaCorHex(hex)}
                className="flex h-11 w-11 items-center justify-center rounded-full transition hover:bg-[#e2e8f0]/60"
              >
                <span
                  style={{ backgroundColor: hex }}
                  className={`h-6 w-6 rounded-full border transition ${
                    novaCorHex.toLowerCase() === hex
                      ? "scale-110 border-[#021849] ring-2 ring-[#0066e6]/40"
                      : "border-[#cbd5e1]"
                  }`}
                />
              </button>
            ))}
          </div>
        </form>
      )}

      {carregando ? (
        <AppLoader mensagem="Carregando cores de coletes..." compacto />
      ) : coletes.length === 0 ? (
        <p className="text-xs text-[#5a6270]">Nenhuma cor cadastrada ainda.</p>
      ) : (
        <ul className="divide-y divide-[#f1f5f9] rounded-xl border border-[#e2e8f0]">
          {coletes.map((c) => {
            const emEdicao = editandoId === c.id;
            const clara = corHexEhClara(c.cor_hex);

            if (emEdicao) {
              return (
                <li key={c.id} className="space-y-3 bg-[#f8fafc] p-3.5">
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                    <div className="flex flex-1 items-center gap-2">
                      <input
                        type="color"
                        aria-label="Editar cor"
                        value={editCorHex}
                        onChange={(e) => setEditCorHex(e.target.value)}
                        disabled={salvando}
                        className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-[#cbd5e1] bg-white p-1"
                      />
                      <input
                        type="text"
                        maxLength={30}
                        value={editNome}
                        onChange={(e) => setEditNome(e.target.value)}
                        disabled={salvando}
                        className="h-10 min-w-0 flex-1 rounded-xl border border-[#cbd5e1] bg-white px-3 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6]"
                      />
                    </div>
                    <label className="flex items-center gap-2 text-xs font-semibold text-[#1a1a2e]">
                      <input
                        type="checkbox"
                        checked={editAtivo}
                        onChange={(e) => setEditAtivo(e.target.checked)}
                        disabled={salvando}
                      />
                      Ativa
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
                    <button
                      type="button"
                      onClick={() => setEditandoId(null)}
                      disabled={salvando}
                      className="min-h-11 rounded-xl border border-[#cbd5e1] bg-white px-3.5 text-xs font-semibold text-[#5a6270] hover:bg-[#f1f5f9]"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={salvando || editNome.trim().length < 2}
                      onClick={() =>
                        salvarEdicao(c.id, {
                          nome: editNome.trim(),
                          cor_hex: editCorHex,
                          ativo: editAtivo,
                        })
                      }
                      className="min-h-11 rounded-xl bg-[#0066e6] px-4 text-xs font-bold text-white hover:bg-[#0052bd] disabled:opacity-50"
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
                      className={`inline-block rounded-full px-2 py-0.5 text-xs font-bold uppercase ${
                        c.ativo
                          ? "bg-[#e8f4ff] text-[#0066e6]"
                          : "bg-[#f1f5f9] text-[#5a6270]"
                      }`}
                    >
                      {c.ativo ? "Ativa" : "Inativa"}
                    </span>
                  </div>
                </div>

                {podeGerenciar && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={salvando}
                      onClick={() =>
                        salvarEdicao(c.id, {
                          nome: c.nome,
                          cor_hex: c.cor_hex,
                          ativo: !c.ativo,
                        })
                      }
                      className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border border-[#cbd5e1] bg-white px-3 py-2 text-xs font-semibold text-[#1a1a2e] transition hover:bg-[#f8fafc] sm:flex-none"
                    >
                      {c.ativo ? "Desativar" : "Ativar"}
                    </button>
                    <button
                      type="button"
                      disabled={salvando}
                      onClick={() => iniciarEdicao(c)}
                      className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border border-[#cbd5e1] bg-white px-3 py-2 text-xs font-semibold text-[#1a1a2e] transition hover:bg-[#f8fafc] sm:flex-none"
                    >
                      Editar
                    </button>
                    {podeExcluir && (
                      <button
                        type="button"
                        disabled={salvando}
                        onClick={() => setColeteExcluir(c)}
                        className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100 sm:flex-none"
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
  );
}
