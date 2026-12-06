"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { formatarTelefone } from "@/src/lib/telefone";
import { AppLoader } from "@/src/components/AppLoader";
import { ConfirmDialog } from "@/src/components/ConfirmDialog";
import { Toast } from "@/src/components/Toast";

interface GrupoItem {
  id: string;
  nome: string;
  papel_adm: boolean;
  papel_fiscal: boolean;
}

interface MembroItem {
  id: string;
  usuario_id: string;
  apelido: string;
  posicao: "linha" | "goleiro";
  estrelas?: number | null;
  papel_adm: boolean;
  papel_fiscal: boolean;
  usuario: {
    id: string;
    nome: string;
    telefone: string;
  };
}

export function MembrosGestaoClient() {
  const searchParams = useSearchParams();
  const grupoIdQuery = searchParams.get("grupoId");

  const [grupos, setGrupos] = useState<GrupoItem[]>([]);
  const [grupoId, setGrupoId] = useState("");
  const [membros, setMembros] = useState<MembroItem[]>([]);
  const [podeEditar, setPodeEditar] = useState(false);
  const [podeVerEstrelas, setPodeVerEstrelas] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [salvandoId, setSalvandoId] = useState<string | null>(null);
  const [editandoMembroId, setEditandoMembroId] = useState<string | null>(null);
  const [nomeRascunho, setNomeRascunho] = useState("");
  const [apelidoRascunho, setApelidoRascunho] = useState("");
  const [telefoneRascunho, setTelefoneRascunho] = useState("");
  const [posicaoRascunho, setPosicaoRascunho] = useState<"linha" | "goleiro">("linha");
  const [membroInativar, setMembroInativar] = useState<MembroItem | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [senhaGerada, setSenhaGerada] = useState<{
    apelido: string;
    senha: string;
  } | null>(null);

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
        if (ativo) {
          setErro("Não foi possível carregar os grupos.");
          setCarregando(false);
        }
      });
    return () => {
      ativo = false;
    };
  }, [grupoIdQuery]);

  useEffect(() => {
    if (!grupoId) return;
    let ativo = true;
    fetch(`/api/grupos/${grupoId}/membros`)
      .then(async (res) => {
        const data = await res.json();
        if (!ativo) return;
        if (!res.ok) {
          setErro(data.erro || "Erro ao carregar membros.");
        } else {
          setErro(null);
          setMembros(data.membros ?? []);
          setPodeVerEstrelas(Boolean(data.permissoes?.podeVerEstrelas));
          setPodeEditar(Boolean(data.permissoes?.podeEditar));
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

  async function alterarEstrelas(membroId: string, valor: string) {
    setSalvandoId(membroId);
    setErro(null);
    setMensagem(null);

    const estrelas = valor === "" ? null : Number(valor);
    const anterior = membros.find((m) => m.id === membroId)?.estrelas ?? null;

    // Atualização otimista para resposta imediata na interface
    setMembros((prev) =>
      prev.map((m) => (m.id === membroId ? { ...m, estrelas } : m)),
    );

    try {
      const res = await fetch(`/api/membros/${membroId}/estrelas`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ estrelas }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMembros((prev) =>
          prev.map((m) =>
            m.id === membroId ? { ...m, estrelas: anterior } : m,
          ),
        );
        setErro(data.erro || "Não foi possível atualizar as estrelas.");
        return;
      }
      setMensagem("Estrelas atualizadas.");
    } catch {
      setMembros((prev) =>
        prev.map((m) =>
          m.id === membroId ? { ...m, estrelas: anterior } : m,
        ),
      );
      setErro("Erro de conexão.");
    } finally {
      setSalvandoId(null);
    }
  }

  async function alternarPapel(
    membro: MembroItem,
    campo: "papel_adm" | "papel_fiscal",
  ) {
    setSalvandoId(membro.id);
    setErro(null);
    setMensagem(null);

    const novoValor = !membro[campo];
    const anteriorAdm = membro.papel_adm;
    const anteriorFiscal = membro.papel_fiscal;

    const otimistaAdm = campo === "papel_adm" ? novoValor : membro.papel_adm;
    const otimistaFiscal =
      campo === "papel_adm" ? false : novoValor;

    // Atualização otimista para resposta imediata na interface
    setMembros((prev) =>
      prev.map((m) =>
        m.id === membro.id
          ? { ...m, papel_adm: otimistaAdm, papel_fiscal: otimistaFiscal }
          : m,
      ),
    );

    try {
      const res = await fetch(`/api/membros/${membro.id}/papeis`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [campo]: novoValor }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMembros((prev) =>
          prev.map((m) =>
            m.id === membro.id
              ? { ...m, papel_adm: anteriorAdm, papel_fiscal: anteriorFiscal }
              : m,
          ),
        );
        setErro(data.erro || "Não foi possível atualizar o papel.");
        return;
      }
      setMembros((prev) =>
        prev.map((m) =>
          m.id === membro.id
            ? {
                ...m,
                papel_adm: data.papel_adm,
                papel_fiscal: data.papel_fiscal,
              }
            : m,
        ),
      );
      setMensagem("Papel atualizado.");
    } catch {
      setMembros((prev) =>
        prev.map((m) =>
          m.id === membro.id
            ? { ...m, papel_adm: anteriorAdm, papel_fiscal: anteriorFiscal }
            : m,
        ),
      );
      setErro("Erro de conexão.");
    } finally {
      setSalvandoId(null);
    }
  }

  async function resetarSenha(membro: MembroItem) {
    if (!grupoId) return;
    setSalvandoId(membro.id);
    setErro(null);
    setMensagem(null);
    setSenhaGerada(null);

    try {
      const res = await fetch(
        `/api/grupos/${grupoId}/membros/${membro.id}/resetar-senha`,
        { method: "POST" },
      );
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível gerar senha temporária.");
        return;
      }
      setSenhaGerada({
        apelido: membro.apelido,
        senha: data.senhaTemporaria,
      });
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setSalvandoId(null);
    }
  }

  function iniciarEdicaoDados(membro: MembroItem) {
    setErro(null);
    setMensagem(null);
    setEditandoMembroId(membro.id);
    setNomeRascunho(membro.usuario.nome);
    setApelidoRascunho(membro.apelido);
    setTelefoneRascunho(formatarTelefone(membro.usuario.telefone));
    setPosicaoRascunho(membro.posicao);
  }

  function cancelarEdicaoDados() {
    setEditandoMembroId(null);
    setNomeRascunho("");
    setApelidoRascunho("");
    setTelefoneRascunho("");
  }

  async function salvarDadosMembro(e: FormEvent, membro: MembroItem) {
    e.preventDefault();
    const novoNome = nomeRascunho.trim();
    const novoApelido = apelidoRascunho.trim();
    const novoTelefone = telefoneRascunho.trim();

    if (novoNome.length < 2) {
      setErro("O nome deve ter pelo menos 2 caracteres.");
      setMensagem(null);
      return;
    }
    if (novoApelido.length < 2) {
      setErro("O apelido deve ter pelo menos 2 caracteres.");
      setMensagem(null);
      return;
    }
    if (novoTelefone.replace(/\D/g, "").length < 10) {
      setErro("Informe um telefone (WhatsApp) válido com DDD.");
      setMensagem(null);
      return;
    }

    setSalvandoId(membro.id);
    setErro(null);
    setMensagem(null);

    try {
      const res = await fetch(`/api/membros/${membro.id}/dados`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome: novoNome,
          apelido: novoApelido,
          telefone: novoTelefone,
          posicao: posicaoRascunho,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível atualizar os dados do membro.");
        return;
      }

      setMembros((prev) =>
        prev.map((item) => {
          if (item.id === membro.id) {
            return {
              ...item,
              apelido: data.apelido,
              posicao: data.posicao,
              usuario: {
                ...item.usuario,
                nome: data.nome,
                telefone: data.telefone,
              },
            };
          }
          if (item.usuario_id === membro.usuario_id) {
            return {
              ...item,
              usuario: {
                ...item.usuario,
                nome: data.nome,
                telefone: data.telefone,
              },
            };
          }
          return item;
        }),
      );
      cancelarEdicaoDados();
      setMensagem("Dados do membro atualizados.");
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setSalvandoId(null);
    }
  }

  async function executarInativarMembro() {
    if (!membroInativar) return;
    const alvo = membroInativar;
    setSalvandoId(alvo.id);
    setErro(null);
    setMensagem(null);

    try {
      const res = await fetch(`/api/membros/${alvo.id}/inativar`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível inativar o membro.");
        return;
      }
      setMembros((prev) => prev.filter((item) => item.id !== alvo.id));
      setMembroInativar(null);
      setMensagem(`${alvo.apelido} foi inativado neste grupo.`);
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setSalvandoId(null);
    }
  }

  const fecharToast = useCallback(() => {
    setMensagem(null);
    setErro(null);
  }, []);

  return (
    <div className="space-y-6">
      <Toast
        mensagem={erro ?? mensagem}
        tipo={erro ? "erro" : "sucesso"}
        onFechar={fecharToast}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#1a1a2e]">
            Membros do grupo
          </h1>
          <p className="text-sm text-[#5a6270]">
            {podeEditar
              ? "Gerencie dados cadastrais, posição, estrelas, papéis (FISCAL/ADM) e senha temporária."
              : "Visualização de membros e estrelas para montagem dos times."}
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

      {senhaGerada && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-bold">
            Senha temporária gerada para {senhaGerada.apelido}:
          </p>
          <div className="mt-2 flex items-center gap-2">
            <code className="rounded-xl bg-white px-3.5 py-1.5 font-mono text-base font-bold">
              {senhaGerada.senha}
            </code>
            <button
              type="button"
              onClick={() => navigator.clipboard.writeText(senhaGerada.senha)}
              className="rounded-xl border border-amber-400 bg-white px-3 py-1.5 text-xs font-bold hover:bg-amber-100"
            >
              Copiar
            </button>
          </div>
          <p className="mt-2 text-xs text-amber-800">
            Envie no WhatsApp do jogador. Ele precisará trocar no próximo login.
          </p>
        </div>
      )}

      <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5">
        {carregando ? (
          <AppLoader mensagem="Carregando membros..." />
        ) : membros.length === 0 ? (
          <p className="rounded-xl bg-[#f4f7fc] p-4 text-center text-sm text-[#5a6270]">
            Nenhum membro ativo neste grupo ainda.
          </p>
        ) : (
          <ul className="divide-y divide-[#f1f5f9]">
            {membros.map((m) => (
              <li
                key={m.id}
                className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-6"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="break-words font-bold text-[#1a1a2e]">
                      {m.usuario.nome}
                    </p>
                    {m.papel_adm && (
                      <span className="shrink-0 rounded-full bg-[#e8f4ff] px-2.5 py-0.5 text-xs font-bold text-[#0066e6]">
                        ADM
                      </span>
                    )}
                    {!m.papel_adm && m.papel_fiscal && (
                      <span className="shrink-0 rounded-full bg-[#e0ecff] px-2.5 py-0.5 text-xs font-bold text-[#021849] dark:bg-[#1a3363] dark:text-[#93c5fd]">
                        FISCAL
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-[#5a6270]">
                    Apelido:{" "}
                    <span className="font-semibold text-[#1a1a2e]">
                      {m.apelido}
                    </span>{" "}
                    · {formatarTelefone(m.usuario.telefone)}
                  </p>

                  {podeEditar && editandoMembroId === m.id && (
                    <form
                      onSubmit={(e) => salvarDadosMembro(e, m)}
                      className="mt-2.5 mb-1 space-y-2.5 rounded-xl border border-[#cbd5e1] bg-[#f8fafc] p-3"
                    >
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#5a6270]">
                            Nome de cadastro
                          </label>
                          <input
                            type="text"
                            value={nomeRascunho}
                            onChange={(e) => setNomeRascunho(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Escape") cancelarEdicaoDados();
                            }}
                            minLength={2}
                            maxLength={120}
                            required
                            autoFocus
                            disabled={salvandoId === m.id}
                            aria-label={`Nome de cadastro de ${m.apelido}`}
                            className="mt-1 min-h-10 w-full rounded-xl border border-[#cbd5e1] bg-white px-3 py-1.5 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6] focus:ring-2 focus:ring-[#0066e6]/20 disabled:opacity-60"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#5a6270]">
                            Apelido no grupo
                          </label>
                          <input
                            type="text"
                            value={apelidoRascunho}
                            onChange={(e) => setApelidoRascunho(e.target.value)}
                            minLength={2}
                            maxLength={60}
                            required
                            disabled={salvandoId === m.id}
                            aria-label={`Apelido de ${m.usuario.nome}`}
                            className="mt-1 min-h-10 w-full rounded-xl border border-[#cbd5e1] bg-white px-3 py-1.5 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6] focus:ring-2 focus:ring-[#0066e6]/20 disabled:opacity-60"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#5a6270]">
                            Telefone (WhatsApp)
                          </label>
                          <input
                            type="tel"
                            inputMode="numeric"
                            value={telefoneRascunho}
                            onChange={(e) => setTelefoneRascunho(e.target.value)}
                            required
                            disabled={salvandoId === m.id}
                            aria-label={`Telefone de ${m.apelido}`}
                            className="mt-1 min-h-10 w-full rounded-xl border border-[#cbd5e1] bg-white px-3 py-1.5 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6] focus:ring-2 focus:ring-[#0066e6]/20 disabled:opacity-60"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#5a6270]">
                            Posição
                          </label>
                          <select
                            value={posicaoRascunho}
                            onChange={(e) =>
                              setPosicaoRascunho(
                                e.target.value as "linha" | "goleiro",
                              )
                            }
                            disabled={salvandoId === m.id}
                            aria-label={`Posição de ${m.apelido}`}
                            className="mt-1 min-h-10 w-full rounded-xl border border-[#cbd5e1] bg-white px-3 py-1.5 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6] focus:ring-2 focus:ring-[#0066e6]/20 disabled:opacity-60"
                          >
                            <option value="linha">Linha</option>
                            <option value="goleiro">Goleiro</option>
                          </select>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="submit"
                          disabled={salvandoId === m.id}
                          className="inline-flex min-h-10 items-center rounded-xl bg-[#0066e6] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#0052bd] disabled:opacity-60"
                        >
                          {salvandoId === m.id ? "Salvando..." : "Salvar dados"}
                        </button>
                        <button
                          type="button"
                          disabled={salvandoId === m.id}
                          onClick={cancelarEdicaoDados}
                          className="inline-flex min-h-10 items-center rounded-xl border border-[#e2e8f0] bg-white px-3.5 py-2 text-xs font-semibold text-[#5a6270] transition hover:bg-[#f4f7fc] disabled:opacity-60"
                        >
                          Cancelar
                        </button>
                      </div>
                    </form>
                  )}
                  <div className="mt-1.5 flex flex-wrap items-center gap-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        m.posicao === "goleiro"
                          ? "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
                          : "bg-[#f1f5f9] text-[#5a6270]"
                      }`}
                    >
                      {m.posicao === "goleiro" ? "Goleiro" : "Linha"}
                    </span>
                    {podeEditar && editandoMembroId !== m.id && (
                      <>
                        <button
                          type="button"
                          disabled={salvandoId === m.id}
                          onClick={() => iniciarEdicaoDados(m)}
                          className="tap-target text-xs font-bold text-[#0066e6] hover:underline disabled:opacity-60"
                        >
                          Editar dados
                        </button>
                        <button
                          type="button"
                          disabled={salvandoId === m.id}
                          onClick={() => setMembroInativar(m)}
                          className="tap-target text-xs font-semibold text-red-600 hover:underline disabled:opacity-60"
                        >
                          Inativar
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap lg:justify-end">
                  {podeVerEstrelas &&
                    (m.posicao !== "goleiro" ? (
                      <div className="flex items-center gap-1.5 lg:w-[10.5rem] lg:justify-end">
                        <span className="text-xs text-[#5a6270]">
                          Estrelas:
                        </span>
                        {podeEditar ? (
                          <select
                            aria-label={`Estrelas de ${m.apelido}`}
                            disabled={salvandoId === m.id}
                            value={m.estrelas ?? ""}
                            onChange={(e) =>
                              alterarEstrelas(m.id, e.target.value)
                            }
                            className="min-h-11 w-[6.75rem] rounded-xl border border-[#cbd5e1] bg-[#f8fafc] px-2.5 py-2 text-xs font-semibold text-[#1a1a2e] outline-none focus:border-[#0066e6] focus:bg-white"
                          >
                            <option value="">Sem nota</option>
                            <option value="1">1 ★</option>
                            <option value="2">2 ★★</option>
                            <option value="3">3 ★★★</option>
                            <option value="4">4 ★★★★</option>
                            <option value="5">5 ★★★★★</option>
                          </select>
                        ) : (
                          <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800">
                            {m.estrelas ? `${m.estrelas} ★` : "Sem nota"}
                          </span>
                        )}
                      </div>
                    ) : (
                      <div
                        aria-hidden="true"
                        className="hidden lg:block lg:w-[10.5rem]"
                      />
                    ))}

                  {podeEditar && (
                    <div className="flex flex-wrap items-center gap-2 lg:w-[20.5rem] lg:flex-nowrap lg:justify-end">
                      {!m.papel_adm && (
                        <button
                          type="button"
                          disabled={salvandoId === m.id}
                          onClick={() => alternarPapel(m, "papel_fiscal")}
                          className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                            m.papel_fiscal
                              ? "border-[#021849]/30 bg-[#e0ecff] text-[#021849] dark:border-[#38c6ff]/50 dark:bg-[#0066e6]/30 dark:text-white"
                              : "border-[#cbd5e1] bg-white text-[#1a1a2e] hover:bg-[#f4f7fc]"
                          }`}
                        >
                          {m.papel_fiscal ? "Remover FISCAL" : "Tornar FISCAL"}
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={salvandoId === m.id}
                        onClick={() => alternarPapel(m, "papel_adm")}
                        className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                          m.papel_adm
                            ? "border-[#bfdbfe] bg-[#e8f4ff] text-[#0066e6] dark:border-[#38c6ff]/50 dark:bg-[#0066e6]/30 dark:text-[#7cc4ff]"
                            : "border-[#cbd5e1] bg-white text-[#1a1a2e] hover:bg-[#f4f7fc]"
                        }`}
                      >
                        {m.papel_adm ? "Remover ADM" : "Tornar ADM"}
                      </button>

                      <button
                        type="button"
                        disabled={salvandoId === m.id}
                        onClick={() => resetarSenha(m)}
                        className="inline-flex min-h-11 items-center whitespace-nowrap rounded-xl border border-[#cbd5e1] bg-white px-3 py-2 text-xs font-semibold text-[#1a1a2e] transition hover:bg-[#f4f7fc]"
                      >
                        Resetar senha
                      </button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog
        aberto={Boolean(membroInativar)}
        titulo="Inativar membro no grupo?"
        descricao={
          membroInativar
            ? `${membroInativar.apelido} (${membroInativar.usuario.nome}) deixará de aparecer como membro ativo deste grupo e perderá eventuais papéis de ADM/Fiscal. O histórico de partidas será preservado.`
            : ""
        }
        labelConfirmar="Inativar membro"
        variante="destrutivo"
        processando={salvandoId !== null}
        onCancelar={() => setMembroInativar(null)}
        onConfirmar={() => void executarInativarMembro()}
      />
    </div>
  );
}
