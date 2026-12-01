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
      <h1 className="text-2xl font-extrabold tracking-tight text-[#1a1a2e]">
        Usuários
      </h1>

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
          className="flex-1 rounded-xl border border-[#cbd5e1] bg-white px-3.5 py-2.5 text-sm text-[#1a1a2e] outline-none focus:border-[#007a38]"
        />
        <button
          type="submit"
          className="rounded-xl bg-[#007a38] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#00602c]"
        >
          Buscar
        </button>
      </form>

      {senhaGerada && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-bold">
            Senha temporária gerada para {senhaGerada.nome}:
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
            Envie esta senha para o usuário. Ele será obrigado a trocá-la no próximo login.
          </p>
        </div>
      )}

      {erro && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
          {erro}
        </div>
      )}

      <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5">
        {carregando ? (
          <p className="text-sm text-[#5a6270]">Carregando...</p>
        ) : usuarios.length === 0 ? (
          <p className="rounded-xl bg-[#f5f7fa] p-4 text-center text-sm text-[#5a6270]">
            Nenhum usuário encontrado.
          </p>
        ) : (
          <ul className="divide-y divide-[#f1f5f9]">
            {usuarios.map((u) => (
              <li
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div>
                  <p className="font-bold text-[#1a1a2e]">
                    {u.nome}{" "}
                    {u.is_superadmin && (
                      <span className="ml-1 rounded-full bg-[#e8f4ee] px-2 py-0.5 text-[10px] font-bold text-[#007a38]">
                        SUPERADMIN
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-[#5a6270]">
                    {formatarTelefone(u.telefone)}
                    {u.email ? ` · ${u.email}` : ""}
                  </p>
                  {u.membros && u.membros.length > 0 && (
                    <p className="mt-1 text-xs text-[#5a6270]">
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
                    className="rounded-xl border border-[#e2e8f0] bg-white px-3 py-1.5 text-xs font-semibold text-[#1a1a2e] transition hover:bg-[#f5f7fa] disabled:opacity-60"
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
                      className="rounded-xl border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-60"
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
