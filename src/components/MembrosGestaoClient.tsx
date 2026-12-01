"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { formatarTelefone } from "@/src/lib/telefone";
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
          <h1 className="text-2xl font-bold text-zinc-900">Membros do grupo</h1>
          <p className="text-sm text-zinc-500">
            {podeEditar
              ? "Gerencie estrelas, papéis (Fiscal/ADM) e senha temporária."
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

      {senhaGerada && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-semibold">
            Senha temporária gerada para {senhaGerada.apelido}:
          </p>
          <div className="mt-2 flex items-center gap-2">
            <code className="rounded bg-white px-3 py-1.5 font-mono text-base font-bold">
              {senhaGerada.senha}
            </code>
            <button
              type="button"
              onClick={() => navigator.clipboard.writeText(senhaGerada.senha)}
              className="rounded-lg border border-amber-400 px-3 py-1.5 text-xs font-semibold hover:bg-amber-100"
            >
              Copiar
            </button>
          </div>
          <p className="mt-2 text-xs text-amber-800">
            Envie no WhatsApp do jogador. Ele precisará trocar no próximo login.
          </p>
        </div>
      )}

      <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
        {carregando ? (
          <p className="text-sm text-zinc-500">Carregando...</p>
        ) : membros.length === 0 ? (
          <p className="text-sm text-zinc-500">
            Nenhum membro ativo neste grupo ainda.
          </p>
        ) : (
          <ul className="divide-y divide-zinc-100">
            {membros.map((m) => (
              <li
                key={m.id}
                className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-semibold text-zinc-900">
                    {m.apelido}{" "}
                    <span className="font-normal text-zinc-500">
                      ({m.usuario.nome})
                    </span>
                  </p>
                  <p className="text-xs text-zinc-500">
                    {formatarTelefone(m.usuario.telefone)} · Posição:{" "}
                    <span className="font-medium capitalize text-zinc-700">
                      {m.posicao}
                    </span>
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {m.papel_adm && (
                      <span className="rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                        ADM
                      </span>
                    )}
                    {!m.papel_adm && m.papel_fiscal && (
                      <span className="rounded bg-blue-100 px-2 py-0.5 text-[11px] font-semibold text-blue-800">
                        Fiscal
                      </span>
                    )}
                    {!m.papel_adm && !m.papel_fiscal && (
                      <span className="rounded bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-600">
                        Jogador
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {podeVerEstrelas && (
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-zinc-500">Estrelas:</span>
                      {podeEditar ? (
                        <select
                          aria-label={`Estrelas de ${m.apelido}`}
                          disabled={salvandoId === m.id}
                          value={m.estrelas ?? ""}
                          onChange={(e) =>
                            alterarEstrelas(m.id, e.target.value)
                          }
                          className="rounded-lg border border-zinc-300 bg-white px-2 py-1 text-xs font-medium text-zinc-800"
                        >
                          <option value="">Sem nota</option>
                          <option value="1">1 ★</option>
                          <option value="2">2 ★★</option>
                          <option value="3">3 ★★★</option>
                          <option value="4">4 ★★★★</option>
                          <option value="5">5 ★★★★★</option>
                        </select>
                      ) : (
                        <span className="rounded bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800">
                          {m.estrelas ? `${m.estrelas} ★` : "Sem nota"}
                        </span>
                      )}
                    </div>
                  )}

                  {podeEditar && (
                    <>
                      {!m.papel_adm && (
                        <button
                          type="button"
                          disabled={salvandoId === m.id}
                          onClick={() => alternarPapel(m, "papel_fiscal")}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                            m.papel_fiscal
                              ? "border-blue-300 bg-blue-50 text-blue-800"
                              : "border-zinc-300 text-zinc-600 hover:bg-zinc-50"
                          }`}
                        >
                          {m.papel_fiscal ? "Remover Fiscal" : "Tornar Fiscal"}
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={salvandoId === m.id}
                        onClick={() => alternarPapel(m, "papel_adm")}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                          m.papel_adm
                            ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                            : "border-zinc-300 text-zinc-600 hover:bg-zinc-50"
                        }`}
                      >
                        {m.papel_adm ? "Remover ADM" : "Tornar ADM"}
                      </button>

                      <button
                        type="button"
                        disabled={salvandoId === m.id}
                        onClick={() => resetarSenha(m)}
                        className="rounded-lg border border-zinc-300 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                      >
                        Resetar senha
                      </button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
