import { NextResponse, type NextRequest } from "next/server";

const METODOS_MUTACAO = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const ROTAS_ISENTAS_CSRF = new Set(["/api/tick"]);

function obterOrigensPermitidas(request: NextRequest): Set<string> {
  const origens = new Set<string>([request.nextUrl.origin]);
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl) {
    try {
      origens.add(new URL(appUrl).origin);
    } catch {
      // ignora APP_URL malformada
    }
  }
  return origens;
}

function extrairOrigemHeader(valor: string | null): string | null {
  if (!valor) return null;
  try {
    return new URL(valor).origin;
  } catch {
    return null;
  }
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 1. HTTPS obrigatório em produção (atrás de proxy reverso)
  if (process.env.NODE_ENV === "production") {
    const proto = request.headers.get("x-forwarded-proto");
    const host = request.headers.get("host") ?? "";
    const ehLocal =
      host.startsWith("localhost") ||
      host.startsWith("127.0.0.1") ||
      host.startsWith("[::1]");

    if (proto === "http" && !ehLocal) {
      const urlHttps = request.nextUrl.clone();
      urlHttps.protocol = "https:";
      return NextResponse.redirect(urlHttps, 301);
    }
  }

  // 2. CORS restrito e proteção CSRF nas rotas de API
  if (pathname.startsWith("/api/")) {
    const origensPermitidas = obterOrigensPermitidas(request);
    const origin = request.headers.get("origin");

    if (request.method === "OPTIONS") {
      if (!origin || !origensPermitidas.has(origin)) {
        return new NextResponse(null, { status: 403 });
      }
      return new NextResponse(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": origin,
          "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type, Authorization",
          "Access-Control-Max-Age": "86400",
          Vary: "Origin",
        },
      });
    }

    if (METODOS_MUTACAO.has(request.method) && !ROTAS_ISENTAS_CSRF.has(pathname)) {
      const secFetchSite = request.headers.get("sec-fetch-site");
      if (secFetchSite === "cross-site") {
        console.warn("[SEGURANCA] Bloqueio CSRF (sec-fetch-site=cross-site)", {
          pathname,
          origin,
        });
        return NextResponse.json(
          { erro: "Origem da requisição não autorizada.", codigo: "csrf_bloqueado" },
          { status: 403 },
        );
      }

      if (origin && !origensPermitidas.has(origin)) {
        console.warn("[SEGURANCA] Bloqueio CSRF/CORS (Origin divergente)", {
          pathname,
          origin,
        });
        return NextResponse.json(
          { erro: "Origem da requisição não autorizada.", codigo: "csrf_bloqueado" },
          { status: 403 },
        );
      }

      if (!origin) {
        const refererOrigin = extrairOrigemHeader(request.headers.get("referer"));
        if (refererOrigin && !origensPermitidas.has(refererOrigin)) {
          console.warn("[SEGURANCA] Bloqueio CSRF (Referer divergente)", {
            pathname,
            refererOrigin,
          });
          return NextResponse.json(
            { erro: "Origem da requisição não autorizada.", codigo: "csrf_bloqueado" },
            { status: 403 },
          );
        }
      }
    }

    const res = NextResponse.next();
    if (origin && origensPermitidas.has(origin)) {
      res.headers.set("Access-Control-Allow-Origin", origin);
      res.headers.set("Vary", "Origin");
    }
    return res;
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)",
  ],
};
