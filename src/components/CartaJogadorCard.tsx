"use client";

import { useState } from "react";
import {
  gerarTextoCartaWhatsapp,
  type EstatisticasTemporada,
} from "@/src/domain/temporada";

interface Props {
  nomeUsuario: string;
  stats: EstatisticasTemporada;
}

export function CartaJogadorCard({ nomeUsuario, stats }: Props) {
  const [copiado, setCopiado] = useState(false);

  const textoCompartilhar = gerarTextoCartaWhatsapp(nomeUsuario, stats);
  const urlWhatsapp = `https://wa.me/?text=${encodeURIComponent(textoCompartilhar)}`;

  const inicial = (
    stats.apelido?.trim()?.[0] ||
    nomeUsuario?.trim()?.[0] ||
    "J"
  ).toUpperCase();

  const siglaPosicao = stats.posicao === "goleiro" ? "GOL" : "LIN";
  const rotuloPosicao = stats.posicao === "goleiro" ? "Goleiro" : "Linha";

  async function copiarResumo() {
    try {
      await navigator.clipboard.writeText(textoCompartilhar);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2200);
    } catch {
      // ignora em navegadores sem permissão de clipboard
    }
  }

  return (
    <section className="space-y-3">
      <div className="relative overflow-hidden rounded-3xl border border-[#38c6ff]/35 bg-gradient-to-br from-[#021849] via-[#072663] to-[#021438] p-5 text-white shadow-lg">
        {/* Brilho decorativo esportivo */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-[#38c6ff]/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 -left-16 h-44 w-44 rounded-full bg-[#0066e6]/25 blur-3xl"
        />

        {/* Topo da carta: Temporada + Escudo */}
        <div className="relative flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-peneira.png"
              alt="Peneira FC"
              className="h-7 w-7 shrink-0 object-contain"
            />
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-widest text-[#38c6ff]">
                Carta do Jogador
              </p>
              <p className="text-[11px] font-semibold text-[#c5d5e9]">
                Temporada {stats.ano}
              </p>
            </div>
          </div>

          <span className="rounded-xl border border-[#38c6ff]/40 bg-[#0066e6]/30 px-2.5 py-1 text-xs font-extrabold tracking-wider text-[#38c6ff]">
            {siglaPosicao}
          </span>
        </div>

        {/* Destaque central: Avatar + Aproveitamento + Nome */}
        <div className="relative mt-5 flex items-center gap-4">
          <div className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0066e6] to-[#38c6ff] text-2xl font-black text-white shadow-md ring-2 ring-white/25">
            {inicial}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-xl font-black tracking-tight text-white">
              {stats.apelido || nomeUsuario}
            </h2>
            <p className="truncate text-xs font-medium text-[#c5d5e9]">
              {rotuloPosicao}
              {stats.grupoNome ? ` · ${stats.grupoNome}` : ""}
            </p>
          </div>
          <div className="shrink-0 rounded-2xl border border-white/15 bg-white/10 px-3 py-2 text-center backdrop-blur-xs">
            <p className="text-lg leading-none font-black text-[#38c6ff]">
              {stats.aproveitamento}%
            </p>
            <p className="mt-0.5 text-[9px] font-bold uppercase tracking-wider text-[#c5d5e9]">
              Aprov.
            </p>
          </div>
        </div>

        {/* Grade de estatísticas da temporada (6 atributos estilo carta) */}
        <div className="relative mt-5 grid grid-cols-3 gap-2">
          <div className="rounded-2xl border border-white/10 bg-white/8 px-3 py-2.5 text-center">
            <p className="text-lg font-black text-white">{stats.rodadas}</p>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#9fb3d1]">
              Rodadas
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/8 px-3 py-2.5 text-center">
            <p className="text-lg font-black text-[#38c6ff]">{stats.gols}</p>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#9fb3d1]">
              Gols
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/8 px-3 py-2.5 text-center">
            <p className="text-lg font-black text-white">
              {stats.assistencias}
            </p>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#9fb3d1]">
              Assist.
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/8 px-3 py-2.5 text-center">
            <p className="text-lg font-black text-emerald-300">
              {stats.vitorias}
            </p>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#9fb3d1]">
              Vitórias
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/8 px-3 py-2.5 text-center">
            <p className="text-lg font-black text-white">{stats.partidas}</p>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#9fb3d1]">
              Partidas
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/8 px-3 py-2.5 text-center">
            <p className="text-lg font-black text-amber-300">
              {stats.participacoesGol}
            </p>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#9fb3d1]">
              G + A
            </p>
          </div>
        </div>

        {/* Rodapé de ações: WhatsApp + Copiar */}
        <div className="relative mt-5 grid grid-cols-2 gap-2.5">
          <a
            href={urlWhatsapp}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-3 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-600 active:scale-[0.98]"
          >
            <svg
              className="h-4 w-4 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
            </svg>
            <span>WhatsApp</span>
          </a>
          <button
            type="button"
            onClick={copiarResumo}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3 py-2.5 text-xs font-bold text-white transition hover:bg-white/20 active:scale-[0.98]"
          >
            <svg
              className="h-4 w-4 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
            <span>{copiado ? "Copiado!" : "Copiar resumo"}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
