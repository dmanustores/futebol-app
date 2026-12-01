"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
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

export function ConfiguracoesGrupoClient() {
  const searchParams = useSearchParams();
  const grupoParam = searchParams.get("grupoId");

  const [grupos, setGrupos] = useState<GrupoItem[]>([]);
  const [grupoId, setGrupoId] = useState<string>(grupoParam ?? "");
  const [grupoCarregadoId, setGrupoCarregadoId] = useState<string>("");
  const [form, setForm] = useState<GrupoFormValores>(GRUPO_FORM_INICIAL);
  const [podeEditar, setPodeEditar] = useState(false);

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
        });
        setPodeEditar(Boolean(data.permissoes?.podeEditar));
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900">
            Configurações do grupo
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Edite o nome do grupo, chave Pix, dia e horário do jogo e local com
            localização.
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
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-600"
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
        {carregandoGrupos || carregandoConfig ? (
          <p className="text-sm text-zinc-500">Carregando...</p>
        ) : !grupoId ? (
          <p className="text-sm text-zinc-500">Nenhum grupo disponível.</p>
        ) : (
          <form onSubmit={salvar} className="space-y-4">
            {!podeEditar && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Apenas administradores do grupo podem alterar estas
                configurações.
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
                  className="font-medium text-emerald-700 hover:underline"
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
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {salvando ? "Salvando..." : "Salvar configurações"}
                </button>
              </div>
            )}
          </form>
        )}
      </section>
    </div>
  );
}
