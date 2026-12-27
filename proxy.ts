import { NextResponse, type NextRequest } from "next/server";

const METODOS_MUTACAO = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const ROTAS_ISENTAS_CSRF = new Set(["/api/tick", "/api/webhooks/mercadopago"]);
const NOME_COOKIE_SESSAO = "futebol_sessao";
const PREFIXOS_PROTEGIDOS = [
  "/inicio",
  "/lista",
  "/minha-inscricao",
  "/times",
  "/partidas",
  "/ranking",
  "/historico",
  "/perfil",
  "/gestao",
  "/superadmin",
  "/trocar-senha",
];

function ehRotaProtegida(pathname: string): boolean {
  return PREFIXOS_PROTEGIDOS.some(
    (prefixo) => pathname === prefixo || pathname.startsWith(`${prefixo}/`),
  );
}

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

function htmlManutencao(): string {
  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="theme-color" content="#021849" />
  <title>Peneira FC — Atualização rápida</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: linear-gradient(160deg, #021849 0%, #0a2d7a 100%);
      color: #f8fafc;
    }
    .card {
      width: 100%;
      max-width: 420px;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 20px;
      padding: 32px 24px;
      text-align: center;
      backdrop-filter: blur(12px);
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.35);
    }
    img { width: 72px; height: 72px; object-fit: contain; margin-bottom: 16px; border-radius: 14px; }
    h1 { font-size: 1.35rem; font-weight: 700; margin-bottom: 10px; }
    p { font-size: 0.95rem; line-height: 1.5; color: #cbd5e1; margin-bottom: 22px; }
    button {
      appearance: none;
      border: 0;
      border-radius: 12px;
      padding: 12px 20px;
      font-size: 0.95rem;
      font-weight: 600;
      background: #22c55e;
      color: #052e16;
      cursor: pointer;
    }
    button:active { transform: scale(0.98); }
  </style>
</head>
<body>
  <main class="card">
    <img src="/logo-peneira.png" alt="Peneira FC" />
    <h1>Estamos em atualização rápida</h1>
    <p>Estamos migrando o servidor para o Brasil para deixar o app ainda mais rápido. Voltamos em instantes!</p>
    <button type="button" onclick="window.location.reload()">Tentar novamente</button>
  </main>
</body>
</html>`;
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (process.env.MODO_MANUTENCAO === "1") {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        {
          erro: "App em atualização rápida. Voltamos em instantes.",
          codigo: "manutencao",
        },
        {
          status: 503,
          headers: { "Retry-After": "300", "Cache-Control": "no-store" },
        },
      );
    }
    return new NextResponse(htmlManutencao(), {
      status: 503,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Retry-After": "300",
        "Cache-Control": "no-store",
      },
    });
  }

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

  // 3. Preserva o caminho completo (?next=...) ao redirecionar navegador sem sessão para /login
  if (
    request.method === "GET" &&
    ehRotaProtegida(pathname) &&
    !request.cookies.get(NOME_COOKIE_SESSAO)?.value &&
    !request.headers.get("next-router-prefetch") &&
    request.headers.get("accept")?.includes("text/html")
  ) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    loginUrl.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)",
  ],
};
