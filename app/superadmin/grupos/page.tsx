"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface GrupoResumo {
  id: string;
  nome: string;
  codigo_convite: string;
  fuso: string;
  ativos: number;
  pendentes: number;
}

export default function SuperadminGruposPage() {
  const [grupos, setGrupos] = useState<GrupoResumo[]>([]);
  const [nome, setNome] = useState("");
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
        body: JSON.stringify({ nome }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível criar o grupo.");
        return;
      }
      setNome("");
      setMensagem(`Grupo "${data.grupo.nome}" criado com sucesso!`);
      await carregar();
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setCriando(false);
    }
  }

  async function copiarConvite(codigo: string) {
    const url = `${window.location.origin}/cadastro/${codigo}`;
    await navigator.clipboard.writeText(url);
    setMensagem("Link de convite copiado!");
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-zinc-900">Grupos</h1>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-zinc-900">
          Criar novo grupo
        </h2>
        <form onSubmit={criarGrupo} className="mt-3 flex flex-wrap gap-2">
          <input
            type="text"
            required
            placeholder="Nome do grupo (ex.: Futebol de Segunda)"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            className="min-w-[220px] flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
          />
          <button
            type="submit"
            disabled={criando}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {criando ? "Criando..." : "Criar grupo"}
          </button>
        </form>
      </section>

      {mensagem && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {mensagem}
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
        ) : grupos.length === 0 ? (
          <p className="text-sm text-zinc-500">Nenhum grupo cadastrado.</p>
        ) : (
          <ul className="divide-y divide-zinc-100">
            {grupos.map((g) => (
              <li
                key={g.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div>
                  <p className="font-semibold text-zinc-900">{g.nome}</p>
                  <p className="text-xs text-zinc-500">
                    {g.ativos} ativo(s) · {g.pendentes} pendente(s) · Convite:{" "}
                    <code>/cadastro/{g.codigo_convite}</code>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => copiarConvite(g.codigo_convite)}
                    className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    Copiar link
                  </button>
                  <Link
                    href={`/gestao/pendentes?grupoId=${g.id}`}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Pendentes ({g.pendentes})
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
