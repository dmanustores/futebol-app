"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { formatarDataHoraFuso } from "@/src/domain/tempo";

interface GrupoItem {
  id: string;
  nome: string;
}

interface AlocacaoPublica {
  inscricaoId: string;
  membroId: string;
  apelido: string;
  time: "A" | "B" | "C";
  papel: "goleiro" | "linha";
}

interface TimesData {
  grupoNome: string;
  fuso: string;
  jogoDataHora: string;
  sorteio: {
    id: string;
    versao: number;
    status: string;
    confirmado_em: string | null;
  } | null;
  alocacoes: AlocacaoPublica[];
}

export function TimesClient() {
  const searchParams = useSearchParams();
  const grupoIdQuery = searchParams.get("grupoId");

  const [grupos, setGrupos] = useState<GrupoItem[]>([]);
  const [grupoId, setGrupoId] = useState("");
  const [dados, setDados] = useState<TimesData | null>(null);
  const [carregando, setCarregando] = useState(true);

  const carregar = useCallback(async (idGrupo: string) => {
    try {
      const resJogo = await fetch(`/api/grupos/${idGrupo}/jogo-atual`);
      const jsonJogo = await resJogo.json();
      if (!resJogo.ok || !jsonJogo.jogo?.id) {
        setDados(null);
        return;
      }

      const resSort = await fetch(`/api/jogos/${jsonJogo.jogo.id}/sorteio-atual`);
      const jsonSort = await resSort.json();
      setDados({
        grupoNome: jsonJogo.grupo?.nome ?? "",
        fuso: jsonJogo.grupo?.fuso || "America/Sao_Paulo",
        jogoDataHora: jsonJogo.jogo.data_hora,
        sorteio: jsonSort.sorteio ?? null,
        alocacoes: jsonSort.alocacoes ?? [],
      });
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    let ativo = true;
    fetch("/api/grupos")
      .then((r) => r.json())
      .then((data) => {
        if (!ativo) return;
        const lista = (data.grupos ?? []) as GrupoItem[];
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
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, [grupoIdQuery]);

  useEffect(() => {
    if (!grupoId) return;
    let ativo = true;
    (async () => {
      await carregar(grupoId);
      if (!ativo) return;
    })();
    return () => {
      ativo = false;
    };
  }, [grupoId, carregar]);

  const times: Array<"A" | "B" | "C"> = ["A", "B", "C"];

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900">Times</h1>
          {dados && (
            <p className="text-sm capitalize text-zinc-500">
              {dados.grupoNome} ·{" "}
              {formatarDataHoraFuso(dados.jogoDataHora, dados.fuso)}
            </p>
          )}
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

      {carregando ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 text-sm text-zinc-500">
          Carregando times...
        </div>
      ) : !dados?.sorteio ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 text-sm text-zinc-500">
          Os times ainda não foram sorteados e confirmados para este jogo.
        </div>
      ) : (
        <>
          {dados.sorteio.status === "desatualizado" && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
              Sorteio desatualizado: houve alteração na lista de titulares após a
              confirmação. Aguarde o ajuste do fiscal ou ADM.
            </div>
          )}

          {/* Rolagem horizontal no celular, 3 colunas no computador */}
          <div className="flex gap-4 overflow-x-auto pb-2 md:grid md:grid-cols-3 md:overflow-visible">
            {times.map((letra) => {
              const jogadores = dados.alocacoes
                .filter((a) => a.time === letra)
                .sort((a, b) =>
                  a.papel === b.papel ? 0 : a.papel === "goleiro" ? -1 : 1,
                );

              return (
                <section
                  key={letra}
                  className="min-w-[240px] flex-1 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm"
                >
                  <h2 className="mb-3 border-b border-zinc-100 pb-2 text-base font-bold text-emerald-700">
                    Time {letra}
                  </h2>
                  <ul className="space-y-2">
                    {jogadores.map((j) => (
                      <li
                        key={j.inscricaoId}
                        className="flex items-center justify-between text-sm"
                      >
                        <span className="font-medium text-zinc-900">
                          {j.apelido}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            j.papel === "goleiro"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-zinc-100 text-zinc-600"
                          }`}
                        >
                          {j.papel}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
