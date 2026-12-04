"use client";

import { useEffect, useState } from "react";
import { AppLoader } from "@/src/components/AppLoader";
import { formatarDataHoraFuso } from "@/src/domain/tempo";

interface AvisoItem {
  id: string;
  tipo: string;
  texto: string;
  criado_em: string;
  caminhoDestino?: string;
  whatsappUrl: string;
}

function montarWhatsappNoCliente(aviso: AvisoItem): string {
  if (typeof window === "undefined" || !aviso.caminhoDestino) {
    return aviso.whatsappUrl;
  }
  const urlDestino = `${window.location.origin}${aviso.caminhoDestino}`;
  const limpo = aviso.texto.trim();
  const textoFinal = limpo.includes(urlDestino)
    ? limpo
    : `${limpo}\n\n🔗 ${urlDestino}`;
  return `https://wa.me/?text=${encodeURIComponent(textoFinal)}`;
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
    <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold tracking-tight text-[#1a1a2e]">
          Mural de avisos
        </h2>
        {grupos.length > 1 && (
          <select
            value={grupoId}
            onChange={(e) => {
              setCarregando(true);
              setGrupoId(e.target.value);
            }}
            className="min-h-11 rounded-xl border border-[#cbd5e1] bg-white px-3 py-2 text-xs font-medium text-[#1a1a2e] outline-none focus:border-[#0066e6]"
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
        <AppLoader mensagem="Carregando avisos..." compacto />
      ) : avisos.length === 0 ? (
        <p className="rounded-xl bg-[#f4f7fc] p-4 text-center text-xs text-[#5a6270]">
          Nenhum aviso publicado neste grupo ainda.
        </p>
      ) : (
        <ul className="divide-y divide-[#f1f5f9]">
          {avisos.slice(0, 10).map((a) => (
            <li
              key={a.id}
              className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="min-w-0">
                <p className="whitespace-pre-line text-sm text-[#1a1a2e]">
                  {a.texto}
                </p>
                <p className="mt-1 text-xs capitalize text-[#5a6270]">
                  {formatarDataHoraFuso(a.criado_em)}
                </p>
              </div>
              <a
                href={montarWhatsappNoCliente(a)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 shrink-0 items-center self-start rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] px-3.5 py-2 text-xs font-bold text-[#0066e6] transition hover:bg-[#d6ebff]"
              >
                WhatsApp ↗
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
