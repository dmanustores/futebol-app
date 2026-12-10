import { criarErroClientSchema } from "@/src/schemas/erros-sistema";
import { obterUsuarioIdSessaoSilencioso } from "@/src/server/auth/sessao";
import { getDb } from "@/src/server/db";
import { jsonErro, jsonOk } from "@/src/server/guards";
import { registrarErroSistema } from "@/src/server/radar-erros";

const JANELA_RATE_LIMIT_MS = 60 * 1000;
const MAX_ENVIOS_POR_JANELA = 15;
const historicoPorIp = new Map<string, number[]>();

function extrairIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) {
    const primeiro = fwd.split(",")[0]?.trim();
    if (primeiro) return primeiro.slice(0, 64);
  }
  return request.headers.get("x-real-ip")?.trim().slice(0, 64) || "desconhecido";
}

function excedeuRateLimitIp(ip: string, agoraMs: number): boolean {
  const corte = agoraMs - JANELA_RATE_LIMIT_MS;
  const recentes = (historicoPorIp.get(ip) ?? []).filter((t) => t > corte);
  if (recentes.length >= MAX_ENVIOS_POR_JANELA) {
    historicoPorIp.set(ip, recentes);
    return true;
  }
  recentes.push(agoraMs);
  historicoPorIp.set(ip, recentes);
  if (historicoPorIp.size > 500) {
    for (const [chave, tempos] of historicoPorIp) {
      if (tempos.every((t) => t <= corte)) {
        historicoPorIp.delete(chave);
      }
    }
  }
  return false;
}

async function resolverGrupoValido(
  usuarioId: string | null,
  grupoId: string | null,
): Promise<string | null> {
  if (!usuarioId || !grupoId) return null;
  try {
    const db = getDb();
    const { data: usuario } = await db
      .from("usuarios")
      .select("is_superadmin")
      .eq("id", usuarioId)
      .maybeSingle();

    if (usuario?.is_superadmin) {
      const { data: grupo } = await db
        .from("grupos")
        .select("id")
        .eq("id", grupoId)
        .maybeSingle();
      if (grupo?.id) return grupo.id as string;
    }

    const { data } = await db
      .from("membros")
      .select("grupo_id")
      .eq("usuario_id", usuarioId)
      .eq("grupo_id", grupoId)
      .eq("status", "ativo")
      .maybeSingle();
    return (data?.grupo_id as string | undefined) ?? null;
  } catch {
    return null;
  }
}

/**
 * POST /api/radar-erros
 * Recebe erros automáticos do navegador (crashes React, erros JS, fetch 5xx não tratados).
 * Não depende de autenticação para capturar também falhas em /login e /cadastro.
 */
export async function POST(request: Request) {
  const ip = extrairIp(request);
  if (excedeuRateLimitIp(ip, Date.now())) {
    return jsonOk({ ok: true, limitado: true }, 202);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = criarErroClientSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro("dados_invalidos", 400);
  }

  const dados = parsed.data;
  const usuarioId = await obterUsuarioIdSessaoSilencioso();
  const grupoId = await resolverGrupoValido(usuarioId, dados.grupo_id);
  const userAgent = request.headers.get("user-agent")?.trim().slice(0, 300) ?? null;

  const id = await registrarErroSistema({
    origem: dados.origem,
    nivel: dados.nivel,
    codigo: dados.codigo,
    mensagem: dados.mensagem,
    detalheTecnico: dados.detalhe_tecnico,
    rota: dados.rota,
    rotasRecentes: dados.rotas_recentes,
    metodoHttp: dados.metodo_http,
    ultimoUsuarioId: usuarioId,
    ultimoGrupoId: grupoId,
    userAgent,
    viewport: dados.viewport,
    pwa: dados.pwa,
  });

  return jsonOk({ ok: true, id }, 201);
}
