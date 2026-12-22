"use client";

import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import "leaflet/dist/leaflet.css";
import type L from "leaflet";
import { gerarUrlGoogleMaps } from "@/src/schemas/grupos";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";
import { useDialogA11y } from "@/src/components/useDialogA11y";

interface ResultadoBusca {
  lat: number;
  lng: number;
  titulo: string;
  completo: string;
}

export interface LocalizacaoSelecionada {
  lat: number;
  lng: number;
  url: string;
  endereco: string;
  aplicarEnderecoNoNome: boolean;
}

interface MapaLocalizadorModalProps {
  aberto: boolean;
  latInicial: number | null;
  lngInicial: number | null;
  localNomeAtual: string;
  localUrlAtual?: string;
  onFechar: () => void;
  onConfirmar: (dados: LocalizacaoSelecionada) => void;
}

// Bauru - SP como cidade padrão
const CENTRO_PADRAO: [number, number] = [-22.3145, -49.0606];
const ZOOM_PADRAO = 14;

type EstiloMapa = "mapa" | "satelite";

export function MapaLocalizadorModal({
  aberto,
  latInicial,
  lngInicial,
  localNomeAtual,
  localUrlAtual = "",
  onFechar,
  onConfirmar,
}: MapaLocalizadorModalProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const mapaRef = useRef<L.Map | null>(null);

  useDialogA11y({
    aberto,
    onFechar,
    containerRef: dialogRef,
  });
  const marcadorRef = useRef<L.Marker | null>(null);
  const leafletRef = useRef<typeof L | null>(null);
  const camadaMapaRef = useRef<L.LayerGroup | null>(null);
  const camadaSateliteRef = useRef<L.LayerGroup | null>(null);

  const [estiloMapa, setEstiloMapa] = useState<EstiloMapa>("mapa");
  const [busca, setBusca] = useState(localNomeAtual);
  const [buscando, setBuscando] = useState(false);
  const [resultados, setResultados] = useState<ResultadoBusca[]>([]);
  const [erroBusca, setErroBusca] = useState<string | null>(null);

  const [ponto, setPonto] = useState<{ lat: number; lng: number } | null>(
    latInicial !== null && lngInicial !== null
      ? { lat: latInicial, lng: lngInicial }
      : null,
  );
  const [enderecoDetectado, setEnderecoDetectado] = useState("");
  const [buscandoEndereco, setBuscandoEndereco] = useState(false);
  const [aplicarEndereco, setAplicarEndereco] = useState(!localNomeAtual.trim());

  async function buscarEnderecoReverso(lat: number, lng: number) {
    setBuscandoEndereco(true);
    try {
      const res = await fetch(`/api/geo?lat=${lat}&lng=${lng}`);
      if (res.ok) {
        const data = await res.json();
        setEnderecoDetectado(data.endereco || "");
      }
    } catch {
      // ignora falha silenciosamente; coordenadas continuam válidas
    } finally {
      setBuscandoEndereco(false);
    }
  }

  function posicionarMarcador(
    lat: number,
    lng: number,
    opcoes?: { centralizar?: boolean; zoom?: number; buscarReverso?: boolean },
  ) {
    const leaflet = leafletRef.current;
    const mapa = mapaRef.current;
    if (!leaflet || !mapa) return;

    const icone = leaflet.divIcon({
      className: "custom-map-pin",
      html: `<div style="width:32px;height:32px;display:flex;align-items:center;justify-content:center;transform:translate(-50%,-100%);filter:drop-shadow(0 2px 3px rgba(0,0,0,0.35));">
        <svg viewBox="0 0 24 24" width="32" height="32" fill="#EA4335" stroke="#ffffff" stroke-width="1.5">
          <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5S10.62 6.5 12 6.5s2.5 1.12 2.5 2.5S13.38 11.5 12 11.5z"/>
        </svg>
      </div>`,
      iconSize: [0, 0],
      iconAnchor: [0, 0],
    });

    if (marcadorRef.current) {
      marcadorRef.current.setLatLng([lat, lng]);
    } else {
      const m = leaflet
        .marker([lat, lng], { icon: icone, draggable: true })
        .addTo(mapa);
      m.on("dragend", () => {
        const pos = m.getLatLng();
        setPonto({ lat: pos.lat, lng: pos.lng });
        void buscarEnderecoReverso(pos.lat, pos.lng);
      });
      marcadorRef.current = m;
    }

    if (opcoes?.centralizar) {
      mapa.setView([lat, lng], opcoes.zoom ?? Math.max(mapa.getZoom(), 17));
    }

    setPonto({ lat, lng });
    if (opcoes?.buscarReverso !== false) {
      void buscarEnderecoReverso(lat, lng);
    }
  }

  useEffect(() => {
    if (!aberto) return;
    let cancelado = false;

    async function iniciarMapa() {
      const leaflet = (await import("leaflet")).default;
      if (cancelado || !containerRef.current) return;

      leafletRef.current = leaflet;

      const temInicial = latInicial !== null && lngInicial !== null;
      const centro: [number, number] = temInicial
        ? [latInicial, lngInicial]
        : CENTRO_PADRAO;
      const zoomInicial = temInicial ? 17 : ZOOM_PADRAO;

      const mapa = leaflet.map(containerRef.current, {
        center: centro,
        zoom: zoomInicial,
      });

      // Visual limpo de ruas (Esri World Street Map — sem necessidade de API key)
      const camadaMapa = leaflet.layerGroup([
        leaflet.tileLayer(
          "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
          {
            attribution: "&copy; Esri",
            maxZoom: 19,
          },
        ),
      ]);

      // Visual Satélite + nomes de ruas (Esri World Imagery + Reference)
      const camadaSatelite = leaflet.layerGroup([
        leaflet.tileLayer(
          "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
          {
            attribution: "&copy; Esri",
            maxZoom: 19,
          },
        ),
        leaflet.tileLayer(
          "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}",
          {
            maxZoom: 19,
            opacity: 0.85,
          },
        ),
        leaflet.tileLayer(
          "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
          {
            maxZoom: 19,
            opacity: 0.9,
          },
        ),
      ]);

      camadaMapa.addTo(mapa);
      camadaMapaRef.current = camadaMapa;
      camadaSateliteRef.current = camadaSatelite;

      mapa.on("click", (ev: L.LeafletMouseEvent) => {
        posicionarMarcador(ev.latlng.lat, ev.latlng.lng, {
          centralizar: false,
          buscarReverso: true,
        });
      });

      mapaRef.current = mapa;

      if (temInicial) {
        posicionarMarcador(latInicial, lngInicial, {
          centralizar: false,
          buscarReverso: true,
        });
      } else if (localUrlAtual.trim()) {
        // Se o grupo já tiver um link do Google Maps sem lat/lng salvos, tenta extrair
        try {
          const res = await fetch(
            `/api/geo?url=${encodeURIComponent(localUrlAtual.trim())}`,
          );
          if (res.ok && !cancelado) {
            const data = await res.json();
            if (typeof data.lat === "number" && typeof data.lng === "number") {
              posicionarMarcador(data.lat, data.lng, {
                centralizar: true,
                zoom: 17,
                buscarReverso: true,
              });
            }
          }
        } catch {
          // mantém centro padrão (Bauru)
        }
      }

      setTimeout(() => {
        mapa.invalidateSize();
      }, 100);
    }

    void iniciarMapa();

    return () => {
      cancelado = true;
      if (mapaRef.current) {
        mapaRef.current.remove();
        mapaRef.current = null;
      }
      camadaMapaRef.current = null;
      camadaSateliteRef.current = null;
      marcadorRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto]);

  function alternarEstiloMapa(novo: EstiloMapa) {
    setEstiloMapa(novo);
    const mapa = mapaRef.current;
    const mapaLayer = camadaMapaRef.current;
    const satLayer = camadaSateliteRef.current;
    if (!mapa || !mapaLayer || !satLayer) return;

    if (novo === "satelite") {
      if (mapa.hasLayer(mapaLayer)) mapa.removeLayer(mapaLayer);
      if (!mapa.hasLayer(satLayer)) satLayer.addTo(mapa);
    } else {
      if (mapa.hasLayer(satLayer)) mapa.removeLayer(satLayer);
      if (!mapa.hasLayer(mapaLayer)) mapaLayer.addTo(mapa);
    }
  }

  if (!aberto) return null;

  async function pesquisarEndereco(e?: React.FormEvent) {
    e?.preventDefault();
    const termo = busca.trim();
    if (termo.length < 2) {
      setErroBusca("Digite pelo menos 2 caracteres para buscar.");
      return;
    }

    setBuscando(true);
    setErroBusca(null);
    setResultados([]);

    try {
      const params = new URLSearchParams({ q: termo });
      const mapa = mapaRef.current;
      if (mapa) {
        const b = mapa.getBounds();
        params.set(
          "viewbox",
          `${b.getWest().toFixed(4)},${b.getNorth().toFixed(4)},${b.getEast().toFixed(4)},${b.getSouth().toFixed(4)}`,
        );
      }

      const res = await fetch(`/api/geo?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        setErroBusca(data.erro || "Não foi possível buscar o endereço.");
        return;
      }
      const lista: ResultadoBusca[] = data.resultados ?? [];
      if (lista.length === 0) {
        setErroBusca(
          "Nenhum local encontrado. Tente incluir o nome da rua ou clique diretamente no mapa.",
        );
        return;
      }
      setResultados(lista);
    } catch {
      setErroBusca("Erro de conexão ao buscar endereço.");
    } finally {
      setBuscando(false);
    }
  }

  function usarMinhaLocalizacao() {
    if (!navigator.geolocation) {
      setErroBusca("Seu navegador não suporta geolocalização.");
      return;
    }
    setErroBusca(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        posicionarMarcador(pos.coords.latitude, pos.coords.longitude, {
          centralizar: true,
          zoom: 17,
          buscarReverso: true,
        });
      },
      () => {
        setErroBusca(
          "Não foi possível obter sua localização atual. Verifique a permissão do navegador.",
        );
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  function selecionarResultado(item: ResultadoBusca) {
    setResultados([]);
    setEnderecoDetectado(item.titulo);
    posicionarMarcador(item.lat, item.lng, {
      centralizar: true,
      zoom: 17,
      buscarReverso: false,
    });
  }

  function confirmar() {
    if (!ponto) return;
    onConfirmar({
      lat: ponto.lat,
      lng: ponto.lng,
      url: gerarUrlGoogleMaps(ponto.lat, ponto.lng),
      endereco: enderecoDetectado,
      aplicarEnderecoNoNome: aplicarEndereco && Boolean(enderecoDetectado),
    });
  }

  const urlPreview = ponto ? gerarUrlGoogleMaps(ponto.lat, ponto.lng) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Selecionar localização no mapa"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#e2e8f0] bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-[#e2e8f0] bg-gradient-to-r from-[#f8fbff] to-[#eef5ff] px-5 py-4 text-[#0f172a] dark:border-[#1e3a6e] dark:from-[#021849] dark:to-[#0a2a6b] dark:text-white">
          <div>
            <h3 className="text-base font-extrabold tracking-tight text-[#0f172a] dark:text-white">
              Apontar localização do jogo
            </h3>
            <p className="text-xs text-[#475569] dark:text-[#c5d5e9]">
              Busque o endereço ou clique/arraste o pino no mapa. O link do
              Google Maps é gerado automaticamente.
            </p>
          </div>
          <button
            type="button"
            aria-label="Fechar seletor de localização"
            onClick={onFechar}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#475569] transition hover:bg-[#e2e8f0]/60 hover:text-[#0f172a] dark:text-[#c5d5e9] dark:hover:bg-white/10 dark:hover:text-white"
          >
            <X size={ICON_SIZE.md} strokeWidth={ICON_STROKE} aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-3 overflow-y-auto p-4 sm:p-5">
          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-48 flex-1">
              <Search
                size={16}
                strokeWidth={ICON_STROKE}
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#5a6270] dark:text-[#9fb3d1]"
              />
              <input
                type="search"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void pesquisarEndereco();
                  }
                }}
                placeholder="Buscar rua, arena, bairro ou cidade (ex.: R. Benedito Eleutério, Bauru)..."
                aria-label="Buscar rua, arena, bairro ou cidade"
                className="min-h-11 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafc] py-2 pr-10 pl-9 text-sm text-[#1a1a2e] outline-none focus:border-[#0066e6] focus:bg-white [&::-webkit-search-cancel-button]:appearance-none dark:border-[#1e3a6e] dark:bg-[#071633] dark:text-[#f1f5f9] dark:focus:border-[#38c6ff]"
              />
              {busca && (
                <button
                  type="button"
                  onClick={() => setBusca("")}
                  aria-label="Limpar busca de endereço"
                  className="absolute top-1/2 right-1.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#5a6270] transition-colors hover:bg-[#e2e8f0]/60 hover:text-[#1a1a2e] dark:text-[#9fb3d1] dark:hover:bg-[#1e3a6e]/50 dark:hover:text-white"
                >
                  <X size={15} strokeWidth={ICON_STROKE} aria-hidden="true" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => void pesquisarEndereco()}
              disabled={buscando}
              className="rounded-xl bg-[#0066e6] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-60"
            >
              {buscando ? "Buscando..." : "Buscar"}
            </button>
            <button
              type="button"
              onClick={usarMinhaLocalizacao}
              className="rounded-xl border border-[#cbd5e1] bg-white px-3.5 py-2 text-xs font-semibold text-[#1a1a2e] transition hover:bg-[#f4f7fc]"
            >
              Minha localização
            </button>
          </div>

          {erroBusca && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-800">
              {erroBusca}
            </p>
          )}

          {resultados.length > 0 && (
            <ul className="divide-y divide-[#f1f5f9] rounded-xl border border-[#e2e8f0] bg-[#f8fafc]">
              {resultados.map((item, idx) => (
                <li key={`${item.lat}-${item.lng}-${idx}`}>
                  <button
                    type="button"
                    onClick={() => selecionarResultado(item)}
                    className="w-full px-3.5 py-2 text-left text-xs transition hover:bg-[#e8f4ff]"
                  >
                    <p className="font-bold text-[#1a1a2e]">{item.titulo}</p>
                    <p className="truncate text-[#5a6270]">{item.completo}</p>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="relative">
            <div
              ref={containerRef}
              className="h-72 w-full overflow-hidden rounded-xl border border-[#e2e8f0] sm:h-80"
            />
            <div className="absolute right-2.5 top-2.5 z-[400] flex overflow-hidden rounded-xl border border-[#cbd5e1] bg-white shadow-sm">
              <button
                type="button"
                onClick={() => alternarEstiloMapa("mapa")}
                className={`px-3 py-1 text-xs font-bold transition ${
                  estiloMapa === "mapa"
                    ? "bg-[#0066e6] text-white"
                    : "text-[#5a6270] hover:bg-[#f4f7fc]"
                }`}
              >
                Mapa
              </button>
              <button
                type="button"
                onClick={() => alternarEstiloMapa("satelite")}
                className={`px-3 py-1 text-xs font-bold transition ${
                  estiloMapa === "satelite"
                    ? "bg-[#0066e6] text-white"
                    : "text-[#5a6270] hover:bg-[#f4f7fc]"
                }`}
              >
                Satélite
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-[#e2e8f0] bg-[#f4f7fc] px-3.5 py-2.5 text-xs">
            {ponto ? (
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#1a1a2e]">
                    {buscandoEndereco
                      ? "Identificando endereço..."
                      : enderecoDetectado || "Ponto selecionado no mapa"}
                  </span>
                  {urlPreview && (
                    <a
                      href={urlPreview}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-[#0066e6] hover:underline"
                    >
                      Conferir no Google Maps ↗
                    </a>
                  )}
                </div>
                <p className="text-xs text-[#5a6270]">
                  Coordenadas: {ponto.lat.toFixed(6)}, {ponto.lng.toFixed(6)}
                </p>
                {enderecoDetectado && (
                  <label className="flex items-center gap-2 pt-1 text-[#1a1a2e]">
                    <input
                      type="checkbox"
                      checked={aplicarEndereco}
                      onChange={(e) => setAplicarEndereco(e.target.checked)}
                      className="rounded border-[#cbd5e1] text-[#0066e6] focus:ring-[#0066e6]"
                    />
                    Preencher o campo &quot;Local do jogo&quot; com este
                    endereço
                  </label>
                )}
              </div>
            ) : (
              <p className="text-[#5a6270]">
                Clique em qualquer ponto do mapa ou busque um endereço acima
                para marcar o local do jogo.
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#e2e8f0] px-5 py-3.5">
          <button
            type="button"
            onClick={onFechar}
            className="rounded-xl border border-[#cbd5e1] bg-white px-4 py-2 text-xs font-semibold text-[#5a6270] transition hover:bg-[#f4f7fc]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!ponto}
            onClick={confirmar}
            className="rounded-xl bg-[#0066e6] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#0052bd] disabled:opacity-50"
          >
            Confirmar localização
          </button>
        </div>
      </div>
    </div>
  );
}
