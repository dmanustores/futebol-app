"use client";

import { useState } from "react";
import { Check, Copy, MessageCircle } from "lucide-react";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";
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
  const [erroLogo, setErroLogo] = useState(false);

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
            {!erroLogo && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src="/logo-peneira.png"
                alt="Peneira FC"
                onError={() => setErroLogo(true)}
                className="h-7 w-7 shrink-0 object-contain"
              />
            )}
            <div>
              <p className="text-xs font-extrabold uppercase tracking-widest text-[#38c6ff]">
                Carta do Jogador
              </p>
              <p className="text-xs font-semibold text-[#c5d5e9]">
                Temporada {stats.ano}
              </p>
            </div>
          </div>

          <span className="rounded-xl border border-[#38c6ff]/40 bg-[#0066e6]/30 px-2.5 py-1 text-xs font-extrabold tracking-wider text-[#38c6ff]">
            {siglaPosicao}
          </span>
        </div>

        {/* Destaque central: Avatar + Aproveitamento + Nome */}
        <div className="relative mt-5 flex flex-wrap items-center gap-3 sm:flex-nowrap sm:gap-4">
          <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0066e6] to-[#38c6ff] text-2xl font-black text-white shadow-md ring-2 ring-white/25 min-[360px]:h-16 min-[360px]:w-16">
            {inicial}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="break-words text-lg font-black leading-tight tracking-tight text-white min-[360px]:text-xl">
              {stats.apelido || nomeUsuario}
            </h2>
            <p className="mt-0.5 break-words text-xs font-medium text-[#c5d5e9]">
              {rotuloPosicao}
              {stats.grupoNome ? ` · ${stats.grupoNome}` : ""}
            </p>
          </div>
          <div className="shrink-0 rounded-2xl border border-white/15 bg-white/10 px-2.5 py-1.5 text-center backdrop-blur-xs min-[360px]:px-3 min-[360px]:py-2">
            <p className="text-base leading-none font-black text-[#38c6ff] min-[360px]:text-lg">
              {stats.aproveitamento}%
            </p>
            <p className="mt-0.5 text-xs font-bold uppercase tracking-wider text-[#c5d5e9]">
              Aprov.
            </p>
          </div>
        </div>

        {/* Grade de estatísticas da temporada (6 atributos estilo carta) */}
        <div className="relative mt-5 grid grid-cols-3 gap-2">
          <div className="rounded-2xl border border-white/10 bg-white/8 px-3 py-2.5 text-center">
            <p className="text-lg font-black text-white">{stats.rodadas}</p>
            <p className="text-xs font-bold uppercase tracking-wider text-[#9fb3d1]">
              Rodadas
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/8 px-3 py-2.5 text-center">
            <p className="text-lg font-black text-[#38c6ff]">{stats.gols}</p>
            <p className="text-xs font-bold uppercase tracking-wider text-[#9fb3d1]">
              Gols
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/8 px-3 py-2.5 text-center">
            <p className="text-lg font-black text-white">
              {stats.assistencias}
            </p>
            <p className="text-xs font-bold uppercase tracking-wider text-[#9fb3d1]">
              Assist.
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/8 px-3 py-2.5 text-center">
            <p className="text-lg font-black text-emerald-300">
              {stats.vitorias}
            </p>
            <p className="text-xs font-bold uppercase tracking-wider text-[#9fb3d1]">
              Vitórias
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/8 px-3 py-2.5 text-center">
            <p className="text-lg font-black text-white">{stats.partidas}</p>
            <p className="text-xs font-bold uppercase tracking-wider text-[#9fb3d1]">
              Partidas
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/8 px-3 py-2.5 text-center">
            <p className="text-lg font-black text-amber-300">
              {stats.participacoesGol}
            </p>
            <p className="text-xs font-bold uppercase tracking-wider text-[#9fb3d1]">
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
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-3 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-600 active:scale-[0.98]"
          >
            <MessageCircle size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} className="shrink-0" aria-hidden="true" />
            <span>WhatsApp</span>
          </a>
          <button
            type="button"
            onClick={copiarResumo}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3 py-2.5 text-xs font-bold text-white transition hover:bg-white/20 active:scale-[0.98]"
          >
            {copiado ? (
              <Check size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} className="shrink-0" aria-hidden="true" />
            ) : (
              <Copy size={ICON_SIZE.sm} strokeWidth={ICON_STROKE} className="shrink-0" aria-hidden="true" />
            )}
            <span>{copiado ? "Copiado!" : "Copiar resumo"}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
