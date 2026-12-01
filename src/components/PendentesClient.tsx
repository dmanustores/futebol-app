"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { formatarTelefone } from "@/src/lib/telefone";

interface GrupoItem {
  id: string;
  nome: string;
  codigo_convite?: string;
  papel_adm: boolean;
}

interface PendenteItem {
  id: string;
  apelido: string;
  posicao: "linha" | "goleiro";
  criado_em: string;
  usuario: {
    id: string;
    nome: string;
    telefone: string;
    email: string | null;
  };
}

export function PendentesClient() {
  const searchParams = useSearchParams();
  const grupoIdQuery = searchParams.get("grupoId");

  const [grupos, setGrupos] = useState<GrupoItem[]>([]);
  const [grupoId, setGrupoId] = useState<string>("");
  const [pendentes, setPendentes] = useState<PendenteItem[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [acaoId, setAcaoId] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/grupos")
      .then((r) => r.json())
      .then((data) => {
        const lista = ((data.grupos ?? []) as GrupoItem[]).filter(
          (g) => g.papel_adm,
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
        setErro("Não foi possível carregar os grupos.");
        setCarregando(false);
      });
  }, [grupoIdQuery]);

  useEffect(() => {
    if (!grupoId) return;
    let ativo = true;
    fetch(`/api/grupos/${grupoId}/pendentes`)
      .then(async (res) => {
        const data = await res.json();
        if (!ativo) return;
        if (!res.ok) {
          setErro(data.erro || "Erro ao carregar pendentes.");
        } else {
          setErro(null);
          setPendentes(data.pendentes ?? []);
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

  const grupoAtual = grupos.find((g) => g.id === grupoId);

  async function decidir(membroId: string, acao: "aprovar" | "recusar") {
    if (!grupoId) return;
    setAcaoId(membroId);
    setMensagem(null);
    setErro(null);

    try {
      const res = await fetch(
        `/api/grupos/${grupoId}/pendentes/${membroId}/${acao}`,
        { method: "POST" },
      );
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || "Não foi possível processar a ação.");
        return;
      }
      setPendentes((prev) => prev.filter((p) => p.id !== membroId));
      setMensagem(
        acao === "aprovar"
          ? "Cadastro aprovado com sucesso."
          : "Cadastro recusado.",
      );
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setAcaoId(null);
    }
  }

  async function copiarLinkConvite() {
    if (!grupoAtual?.codigo_convite) return;
    const url = `${window.location.origin}/cadastro/${grupoAtual.codigo_convite}`;
    await navigator.clipboard.writeText(url);
    setMensagem("Link de convite copiado!");
  }

  async function renovarConvite() {
    if (!grupoId) return;
    setMensagem(null);
    setErro(null);
    const res = await fetch(`/api/grupos/${grupoId}/convite/renovar`, {
      method: "POST",
    });
    const data = await res.json();
    if (!res.ok) {
      setErro(data.erro || "Não foi possível renovar o convite.");
      return;
    }
    setGrupos((prev) =>
      prev.map((g) =>
        g.id === grupoId ? { ...g, codigo_convite: data.codigo_convite } : g,
      ),
    );
    setMensagem("Novo link de convite gerado!");
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900">
            Cadastros pendentes
          </h1>
          <p className="text-sm text-zinc-500">
            Aprove ou recuse solicitações de entrada no grupo.
          </p>
        </div>

        {grupos.length > 1 && (
          <select
            value={grupoId}
            onChange={(e) => setGrupoId(e.target.value)}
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

      {grupoAtual?.codigo_convite && (
        <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            Link de convite — {grupoAtual.nome}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="flex-1 truncate rounded-lg bg-zinc-100 px-3 py-2 text-xs text-zinc-800">
              /cadastro/{grupoAtual.codigo_convite}
            </code>
            <button
              type="button"
              onClick={copiarLinkConvite}
              className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              Copiar link
            </button>
            <button
              type="button"
              onClick={renovarConvite}
              className="rounded-lg border border-zinc-300 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Renovar código
            </button>
          </div>
        </section>
      )}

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
          <p className="text-sm text-zinc-500">
            Você não é ADM de nenhum grupo.
          </p>
        ) : pendentes.length === 0 ? (
          <p className="text-sm text-zinc-500">
            Nenhum cadastro pendente neste grupo.
          </p>
        ) : (
          <ul className="divide-y divide-zinc-100">
            {pendentes.map((p) => (
              <li
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div>
                  <p className="font-semibold text-zinc-900">
                    {p.usuario.nome}{" "}
                    <span className="font-normal text-zinc-500">
                      ({p.apelido})
                    </span>
                  </p>
                  <p className="text-xs text-zinc-500">
                    {formatarTelefone(p.usuario.telefone)} · Posição:{" "}
                    <span className="capitalize">{p.posicao}</span>
                  </p>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={acaoId === p.id}
                    onClick={() => decidir(p.id, "aprovar")}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    Aprovar
                  </button>
                  <button
                    type="button"
                    disabled={acaoId === p.id}
                    onClick={() => decidir(p.id, "recusar")}
                    className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                  >
                    Recusar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
