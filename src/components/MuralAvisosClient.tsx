"use client";

import { useEffect, useState } from "react";
import { formatarDataHoraFuso } from "@/src/domain/tempo";

interface AvisoItem {
  id: string;
  tipo: string;
  texto: string;
  criado_em: string;
  whatsappUrl: string;
}

export function MuralAvisosClient({
  grupos,
}: {
  grupos: Array<{ id: string; nome: string }>;
}) {
  const [grupoId, setGrupoId] = useState(grupos[0]?.id ?? "");
  const [avisos, setAvisos] = useState<AvisoItem[]>([]);
  const [carregando, setCarregando] = useState(Boolean(grupos[0]?.id));

  useEffect(() => {
    if (!grupoId) return;
    let ativo = true;
    fetch(`/api/grupos/${grupoId}/avisos`)
      .then((r) => r.json())
      .then((data) => {
        if (!ativo) return;
        setAvisos(data.avisos ?? []);
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, [grupoId]);

  if (grupos.length === 0) return null;

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-zinc-900">
          Mural de avisos
        </h2>
        {grupos.length > 1 && (
          <select
            value={grupoId}
            onChange={(e) => {
              setCarregando(true);
              setGrupoId(e.target.value);
            }}
            className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs"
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
        <p className="text-xs text-zinc-500">Carregando avisos...</p>
      ) : avisos.length === 0 ? (
        <p className="text-xs text-zinc-500">
          Nenhum aviso publicado neste grupo ainda.
        </p>
      ) : (
        <ul className="divide-y divide-zinc-100">
          {avisos.slice(0, 10).map((a) => (
            <li
              key={a.id}
              className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="min-w-0">
                <p className="whitespace-pre-line text-sm text-zinc-800">
                  {a.texto}
                </p>
                <p className="mt-1 text-[11px] capitalize text-zinc-400">
                  {formatarDataHoraFuso(a.criado_em)}
                </p>
              </div>
              <a
                href={a.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 self-start rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                Enviar no WhatsApp ↗
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
