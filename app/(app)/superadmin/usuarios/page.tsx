"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Search, X } from "lucide-react";
import { AppLoader } from "@/src/components/AppLoader";
import { ConfirmDialog } from "@/src/components/ConfirmDialog";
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
    telefone: string;
    senha: string;
  } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [resetandoId, setResetandoId] = useState<string | null>(null);
  const [usuarioAnonimizar, setUsuarioAnonimizar] =
    useState<UsuarioItem | null>(null);
  const [editandoUsuarioId, setEditandoUsuarioId] = useState<string | null>(null);
  const [nomeRascunho, setNomeRascunho] = useState("");
  const [telefoneRascunho, setTelefoneRascunho] = useState("");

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
      setSenhaGerada({
        nome: u.nome,
        telefone: u.telefone,
        senha: data.senhaTemporaria,
      });
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setResetandoId(null);
    }
  }

  function anonimizarConta(u: UsuarioItem) {
    setUsuarioAnonimizar(u);
  }

  async function executarAnonimizarConta(u: UsuarioItem) {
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
      setUsuarioAnonimizar(null);
      setMensagem(`Conta de ${u.nome} anonimizada.`);
      await carregar(busca);
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setResetandoId(null);
    }
  }

  function iniciarEdicaoDados(u: UsuarioItem) {
    setErro(null);
    setMensagem(null);
    setEditandoUsuarioId(u.id);
    setNomeRascunho(u.nome);
    setTelefoneRascunho(formatarTelefone(u.telefone));
  }

  function cancelarEdicaoDados() {
    setEditandoUsuarioId(null);
    setNomeRascunho("");
    setTelefoneRascunho("");
  }

  async function salvarDadosUsuario(e: FormEvent, u: UsuarioItem) {
    e.preventDefault();
    const novoNome = nomeRascunho.trim();
    const novoTelefone = telefoneRascunho.trim();

    if (novoNome.length < 2) {
      setErro("O nome deve ter pelo menos 2 caracteres.");
      setMensagem(null);
      return;
    }
    if (novoTelefone.replace(/\D/g, "").length < 10) {
      setErro("Informe um telefone (WhatsApp) válido com DDD.");
      setMensagem(null);
      return;
    }

    setResetandoId(u.id);
    setErro(null);
    setMensagem(null);

    try {
      const res = await fetch(`/api/superadmin/usuarios/${u.id}/dados`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome: novoNome, telefone: novoTelefone }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível atualizar os dados.");
        return;
      }

      setUsuarios((prev) =>
        prev.map((item) =>
          item.id === u.id
            ? { ...item, nome: data.nome, telefone: data.telefone }
            : item,
        ),
      );
      cancelarEdicaoDados();
      setMensagem("Dados do usuário atualizados.");
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setResetandoId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#1a1a2e]">
          Usuários
        </h1>
        <p className="mt-1 text-sm text-[#5a6270]">
          Busque contas, edite nome e telefone de cadastro, gere senhas temporárias ou anonimize usuários (LGPD).
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          carregar(busca);
        }}
        className="flex flex-col gap-2 sm:flex-row"
      >
        <div className="relative min-w-0 flex-1">
          <Search
            size={16}
            strokeWidth={2}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#5a6270] dark:text-[#9fb3d1]"
          />
          <input
            type="search"
            placeholder="Buscar por nome ou telefone..."
            aria-label="Buscar usuário por nome ou telefone"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className="min-h-11 w-full rounded-xl border border-[#cbd5e1] bg-white py-2.5 pr-10 pl-9 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6] [&::-webkit-search-cancel-button]:appearance-none dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#f1f5f9] dark:focus:border-[#38c6ff]"
          />
          {busca && (
            <button
              type="button"
              onClick={() => {
                setBusca("");
                void carregar("");
              }}
              aria-label="Limpar busca de usuários"
              className="absolute top-1/2 right-1.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#5a6270] transition-colors hover:bg-[#e2e8f0]/60 hover:text-[#1a1a2e] dark:text-[#9fb3d1] dark:hover:bg-[#1e3a6e]/50 dark:hover:text-white"
            >
              <X size={15} strokeWidth={2} aria-hidden="true" />
            </button>
          )}
        </div>
        <button
          type="submit"
          className="rounded-xl bg-[#0066e6] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#0052bd]"
        >
          Buscar
        </button>
      </form>

      {senhaGerada && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Senha temporária gerada para ${senhaGerada.nome}`}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#021849]/65 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-md rounded-2xl border border-amber-300 bg-white p-5 shadow-2xl dark:border-amber-400/40 dark:bg-[#0d1e3d]">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
              Senha temporária gerada
            </p>
            <h2 className="mt-1 text-lg font-extrabold text-[#1a1a2e] dark:text-white">
              {senhaGerada.nome}
            </h2>
            <p className="mt-1 text-xs text-[#5a6270] dark:text-[#9fb3d1]">
              Envie esta senha para o usuário. Ele será obrigado a trocá-la no
              próximo login (validade de 24h).
            </p>

            <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-400/30 dark:bg-amber-950/30">
              <code className="select-all font-mono text-xl font-extrabold tracking-wider text-amber-950 dark:text-amber-100">
                {senhaGerada.senha}
              </code>
              <button
                type="button"
                onClick={() => navigator.clipboard.writeText(senhaGerada.senha)}
                className="inline-flex min-h-10 shrink-0 items-center rounded-xl border border-amber-400 bg-white px-3.5 py-2 text-xs font-bold text-amber-950 transition hover:bg-amber-100 dark:border-amber-400/50 dark:bg-[#071633] dark:text-amber-100"
              >
                Copiar
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
              {(() => {
                const digitos = senhaGerada.telefone.replace(/\D/g, "");
                const foneWa = digitos.startsWith("55")
                  ? digitos
                  : `55${digitos}`;
                const textoWa = encodeURIComponent(
                  `Olá ${senhaGerada.nome}! Sua senha temporária no Peneira FC é: ${senhaGerada.senha}\n\nAcesse: ${typeof window !== "undefined" ? `${window.location.origin}/login` : ""}`,
                );
                return (
                  <a
                    href={`https://wa.me/${foneWa}?text=${textoWa}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#25D366] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#1ebe5d]"
                  >
                    Enviar no WhatsApp
                  </a>
                );
              })()}
              <button
                type="button"
                onClick={() => setSenhaGerada(null)}
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#e2e8f0] bg-white px-4 py-2 text-xs font-bold text-[#1a1a2e] transition hover:bg-[#f4f7fc] dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#e2e8f0]"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {erro && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
          {erro}
        </div>
      )}

      {mensagem && (
        <div className="rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] px-3.5 py-2.5 text-sm font-semibold text-[#0066e6]">
          {mensagem}
        </div>
      )}

      <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5">
        {carregando ? (
          <AppLoader mensagem="Carregando usuários..." />
        ) : usuarios.length === 0 ? (
          <p className="rounded-xl bg-[#f4f7fc] p-4 text-center text-sm text-[#5a6270]">
            Nenhum usuário encontrado.
          </p>
        ) : (
          <ul className="divide-y divide-[#f1f5f9]">
            {usuarios.map((u) => (
              <li
                key={u.id}
                className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 md:flex-row md:items-center md:justify-between md:gap-6"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="min-w-0 space-y-1">
                    <p className="min-w-0 font-bold text-[#1a1a2e] [overflow-wrap:anywhere]">
                      {u.nome}
                      {u.is_superadmin && (
                        <span className="ml-2 inline-block rounded-full bg-[#e8f4ff] px-2 py-0.5 align-middle text-xs font-bold text-[#0066e6]">
                          SUPERADMIN
                        </span>
                      )}
                    </p>
                    {u.status !== "bloqueado" && editandoUsuarioId !== u.id && (
                      <div>
                        <button
                          type="button"
                          disabled={resetandoId === u.id}
                          onClick={() => iniciarEdicaoDados(u)}
                          className="tap-target inline-flex items-center text-xs font-bold text-[#0066e6] hover:underline disabled:opacity-60"
                        >
                          Editar dados
                        </button>
                      </div>
                    )}
                  </div>

                  {editandoUsuarioId === u.id && (
                    <form
                      onSubmit={(e) => salvarDadosUsuario(e, u)}
                      className="mt-2 mb-1 space-y-2 rounded-xl border border-[#cbd5e1] bg-[#f8fafc] p-3"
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
                            disabled={resetandoId === u.id}
                            aria-label={`Nome de cadastro de ${u.nome}`}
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
                            disabled={resetandoId === u.id}
                            aria-label={`Telefone de ${u.nome}`}
                            className="mt-1 min-h-10 w-full rounded-xl border border-[#cbd5e1] bg-white px-3 py-1.5 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6] focus:ring-2 focus:ring-[#0066e6]/20 disabled:opacity-60"
                          />
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="submit"
                          disabled={resetandoId === u.id}
                          className="inline-flex min-h-10 items-center rounded-xl bg-[#0066e6] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#0052bd] disabled:opacity-60"
                        >
                          {resetandoId === u.id ? "Salvando..." : "Salvar"}
                        </button>
                        <button
                          type="button"
                          disabled={resetandoId === u.id}
                          onClick={cancelarEdicaoDados}
                          className="inline-flex min-h-10 items-center rounded-xl border border-[#e2e8f0] bg-white px-3.5 py-2 text-xs font-semibold text-[#5a6270] transition hover:bg-[#f4f7fc] disabled:opacity-60"
                        >
                          Cancelar
                        </button>
                      </div>
                    </form>
                  )}
                  <p className="text-xs text-[#5a6270] break-all">
                    {formatarTelefone(u.telefone)}
                    {u.email ? ` · ${u.email}` : ""}
                  </p>
                  {u.membros && u.membros.length > 0 && (
                    <p className="text-xs text-[#5a6270]">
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

                <div className="flex flex-wrap gap-2 md:shrink-0 md:flex-nowrap">
                  <button
                    type="button"
                    disabled={resetandoId === u.id}
                    onClick={() => resetarSenha(u)}
                    className="inline-flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-xl border border-[#e2e8f0] bg-white px-3.5 py-2 text-center text-xs font-semibold text-[#1a1a2e] transition hover:bg-[#f4f7fc] disabled:opacity-60 md:flex-none"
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
                      className="inline-flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-xl border border-red-200 px-3.5 py-2 text-center text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-60 md:flex-none"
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
      <ConfirmDialog
        aberto={usuarioAnonimizar !== null}
        titulo={`Anonimizar a conta de ${usuarioAnonimizar?.nome ?? ""}?`}
        descricao="Pela LGPD, nome e telefone serão substituídos e o acesso desta conta será bloqueado permanentemente."
        labelConfirmar="Sim, anonimizar conta"
        variante="destrutivo"
        processando={resetandoId !== null}
        onCancelar={() => setUsuarioAnonimizar(null)}
        onConfirmar={() => {
          if (usuarioAnonimizar) {
            return executarAnonimizarConta(usuarioAnonimizar);
          }
        }}
      />
    </div>
  );
}
