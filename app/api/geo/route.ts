import { connection } from "next/server";
import { exigirSessao, jsonErro, jsonOk } from "@/src/server/guards";

const NOMINATIM_HEADERS = {
  "User-Agent": "FutebolApp/1.0 (https://futebol-app-kappa.vercel.app)",
  "Accept-Language": "pt-BR,pt;q=0.9",
};

// Bounding box padrão centrado em Bauru - SP (west, north, east, south)
const VIEWBOX_BAURU = "-49.18,-22.22,-48.95,-22.42";

interface NominatimItem {
  display_name?: string;
  lat?: string;
  lon?: string;
  address?: {
    road?: string;
    house_number?: string;
    suburb?: string;
    neighbourhood?: string;
    city?: string;
    town?: string;
    village?: string;
    state?: string;
    amenity?: string;
    leisure?: string;
    building?: string;
  };
}

function formatarEnderecoCurto(item: NominatimItem): string {
  const a = item.address;
  if (!a) return item.display_name ?? "";

  const nomeLocal = a.leisure || a.amenity || a.building;
  const rua = a.road
    ? a.house_number
      ? `${a.road}, ${a.house_number}`
      : a.road
    : undefined;
  const bairro = a.neighbourhood || a.suburb;
  const cidade = a.city || a.town || a.village;

  const partes = [nomeLocal, rua, bairro, cidade].filter(Boolean);
  if (partes.length > 0) {
    return partes.join(" - ").slice(0, 160);
  }
  return (item.display_name ?? "").slice(0, 160);
}

function extrairCoordsDeUrl(urlStr: string): { lat: number; lng: number } | null {
  const padroes = [
    /@(-?\d+\.\d+),(-?\d+\.\d+)/,
    /[?&](?:q|query|ll)=(-?\d+\.\d+),(-?\d+\.\d+)/,
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/,
  ];

  for (const regex of padroes) {
    const match = urlStr.match(regex);
    if (match) {
      const lat = Number(match[1]);
      const lng = Number(match[2]);
      if (
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180
      ) {
        return { lat, lng };
      }
    }
  }
  return null;
}

function isDominioGoogleMaps(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== "http:" && u.protocol !== "https:") return false;
    const h = u.hostname.toLowerCase();
    return (
      h === "maps.app.goo.gl" ||
      h === "goo.gl" ||
      h === "maps.google.com" ||
      h === "www.google.com" ||
      h === "google.com" ||
      h === "www.google.com.br" ||
      h === "google.com.br"
    );
  } catch {
    return false;
  }
}

/**
 * GET /api/geo?q=...&viewbox=... -> busca endereços/locais priorizando a cidade visível
 * GET /api/geo?lat=...&lng=...   -> geocodificação reversa de um ponto clicado no mapa
 * GET /api/geo?url=...           -> extrai coordenadas de um link do Google Maps
 */
export async function GET(request: Request) {
  await connection();
  const auth = await exigirSessao();
  if (!auth.ok) return auth.resposta;

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim();
  const viewbox = searchParams.get("viewbox")?.trim();
  const latStr = searchParams.get("lat");
  const lngStr = searchParams.get("lng");
  const urlParam = searchParams.get("url")?.trim();

  if (urlParam) {
    const diretas = extrairCoordsDeUrl(urlParam);
    if (diretas) return jsonOk(diretas);

    if (!isDominioGoogleMaps(urlParam)) {
      return jsonOk({ lat: null, lng: null });
    }

    try {
      const res = await fetch(urlParam, {
        method: "GET",
        redirect: "follow",
        headers: NOMINATIM_HEADERS,
        signal: AbortSignal.timeout(5000),
      });
      const coords = extrairCoordsDeUrl(res.url);
      if (coords) return jsonOk(coords);
    } catch {
      // ignora erro de rede ao resolver link curto
    }
    return jsonOk({ lat: null, lng: null });
  }

  if (q && q.length >= 2) {
    try {
      const url = new URL("https://nominatim.openstreetmap.org/search");
      url.searchParams.set("q", q);
      url.searchParams.set("format", "jsonv2");
      url.searchParams.set("addressdetails", "1");
      url.searchParams.set("countrycodes", "br");
      url.searchParams.set("limit", "6");
      url.searchParams.set("viewbox", viewbox || VIEWBOX_BAURU);

      const res = await fetch(url.toString(), {
        headers: NOMINATIM_HEADERS,
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) {
        return jsonErro("Não foi possível buscar endereços agora.", 502);
      }

      const dados = (await res.json()) as NominatimItem[];
      const resultados = dados
        .map((item) => {
          const lat = Number(item.lat);
          const lng = Number(item.lon);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
          return {
            lat,
            lng,
            titulo: formatarEnderecoCurto(item),
            completo: item.display_name ?? "",
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      return jsonOk({ resultados });
    } catch {
      return jsonErro("Tempo esgotado ao buscar endereço.", 504);
    }
  }

  if (latStr && lngStr) {
    const lat = Number(latStr);
    const lng = Number(lngStr);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return jsonErro("Coordenadas inválidas.", 400);
    }

    try {
      const url = new URL("https://nominatim.openstreetmap.org/reverse");
      url.searchParams.set("lat", String(lat));
      url.searchParams.set("lon", String(lng));
      url.searchParams.set("format", "jsonv2");
      url.searchParams.set("addressdetails", "1");

      const res = await fetch(url.toString(), {
        headers: NOMINATIM_HEADERS,
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) {
        return jsonOk({ endereco: "" });
      }
      const item = (await res.json()) as NominatimItem;
      return jsonOk({
        endereco: formatarEnderecoCurto(item),
        completo: item.display_name ?? "",
      });
    } catch {
      return jsonOk({ endereco: "" });
    }
  }

  return jsonErro("Informe uma busca (q) ou coordenadas (lat, lng).", 400);
}
