"use client";

import { useCallback, useEffect, useState } from "react";
import { formatarTelefone } from "@/src/lib/telefone";

interface UsuarioItem {
  id: string;
  nome: string;
  telefone: string;
  email: string | null;
  status: string;
  is_superadmin: boolean;
  senha_temporaria: boolean;
  membros?: Array<{
    id: string;
    apelido: string;
    status: string;
    papel_adm: boolean;
    papel_fiscal: boolean;
    grupos: { nome: string } | Array<{ nome: string }> | null;
  }>;
}

export default function SuperadminUsuariosPage() {
  const [busca, setBusca] = useState("");
  const [usuarios, setUsuarios] = useState<UsuarioItem[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [senhaGerada, setSenhaGerada] = useState<{
    nome: string;
    senha: string;
  } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [resetandoId, setResetandoId] = useState<string | null>(null);

  const carregar = useCallback(async (termo: string) => {
    setCarregando(true);
    setErro(null);
    try {
      const qs = termo ? `?q=${encodeURIComponent(termo)}` : "";
      const res = await fetch(`/api/superadmin/usuarios${qs}`);
      const data = await res.json();
      if (res.ok) {
        setUsuarios(data.usuarios ?? []);
      } else {
        setErro(data.erro || "Erro ao carregar usuários.");
      }
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    let ativo = true;
    fetch("/api/superadmin/usuarios")
      .then(async (res) => {
        const data = await res.json();
        if (!ativo) return;
        if (res.ok) {
          setUsuarios(data.usuarios ?? []);
        } else {
          setErro(data.erro || "Erro ao carregar usuários.");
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

  async function resetarSenha(u: UsuarioItem) {
    setResetandoId(u.id);
    setErro(null);
    setSenhaGerada(null);
    try {
      const res = await fetch(`/api/superadmin/usuarios/${u.id}/resetar-senha`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível gerar senha temporária.");
        return;
      }
      setSenhaGerada({ nome: u.nome, senha: data.senhaTemporaria });
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setResetandoId(null);
    }
  }

  async function anonimizarConta(u: UsuarioItem) {
    if (
      !window.confirm(
        `Anonimizar a conta de ${u.nome} (LGPD)? Nome e telefone serão substituídos e o acesso bloqueado permanentemente.`,
      )
    ) {
      return;
    }
    setResetandoId(u.id);
    setErro(null);
    try {
      const res = await fetch(`/api/superadmin/usuarios/${u.id}/anonimizar`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível anonimizar a conta.");
        return;
      }
      await carregar(busca);
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setResetandoId(null);
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-zinc-900">Usuários</h1>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          carregar(busca);
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          placeholder="Buscar por nome ou telefone..."
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          className="flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-600"
        />
        <button
          type="submit"
          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          Buscar
        </button>
      </form>

      {senhaGerada && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-semibold">
            Senha temporária gerada para {senhaGerada.nome}:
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
            Envie esta senha para o usuário. Ele será obrigado a trocá-la no próximo login.
          </p>
        </div>
      )}

      {erro && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {erro}
        </div>
      )}

      <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
        {carregando ? (
          <p className="text-sm text-zinc-500">Carregando...</p>
        ) : usuarios.length === 0 ? (
          <p className="text-sm text-zinc-500">Nenhum usuário encontrado.</p>
        ) : (
          <ul className="divide-y divide-zinc-100">
            {usuarios.map((u) => (
              <li
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div>
                  <p className="font-semibold text-zinc-900">
                    {u.nome}{" "}
                    {u.is_superadmin && (
                      <span className="ml-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                        SUPERADMIN
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-zinc-500">
                    {formatarTelefone(u.telefone)}
                    {u.email ? ` · ${u.email}` : ""}
                  </p>
                  {u.membros && u.membros.length > 0 && (
                    <p className="mt-1 text-xs text-zinc-500">
                      Grupos:{" "}
                      {u.membros
                        .map((m) => {
                          const g = Array.isArray(m.grupos)
                            ? m.grupos[0]
                            : m.grupos;
                          return `${g?.nome ?? "?"} (${m.status})`;
                        })
                        .join(", ")}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={resetandoId === u.id}
                    onClick={() => resetarSenha(u)}
                    className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
                  >
                    {resetandoId === u.id
                      ? "Aguarde..."
                      : "Gerar senha temporária"}
                  </button>
                  {!u.is_superadmin && u.status !== "bloqueado" && (
                    <button
                      type="button"
                      disabled={resetandoId === u.id}
                      onClick={() => anonimizarConta(u)}
                      className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
                    >
                      Anonimizar (LGPD)
                    </button>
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
