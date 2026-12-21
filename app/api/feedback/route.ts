import { after } from "next/server";
import { resumirRelatoLocalmente } from "@/src/domain/resumo-relato";
import {
  criarFeedbackSchema,
  LIMITE_ENVIOS_POR_HORA,
} from "@/src/schemas/feedback";
import type { UsuarioSessao } from "@/src/server/auth/sessao";
import { extrairIpRequisicao } from "@/src/server/auth/ip-rate-limit";
import { verificarRateLimitPersistente } from "@/src/server/auth/rate-limit-persistente";
import { getDb } from "@/src/server/db";
import { exigirSessao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarErroSistema } from "@/src/server/radar-erros";
import { gerarResumoRelatoIA } from "@/src/server/resumo-ia";

async function resolverGrupoDoUsuario(
  usuario: UsuarioSessao,
  grupoIdInformado: string | null,
): Promise<string | null> {
  const db = getDb();

  if (grupoIdInformado) {
    if (usuario.is_superadmin || usuario.is_superadmin_real) {
      const { data: grupo } = await db
        .from("grupos")
        .select("id")
        .eq("id", grupoIdInformado)
        .maybeSingle();

      if (grupo?.id) return grupo.id as string;
    }

    const { data: vinculo } = await db
      .from("membros")
      .select("grupo_id")
      .eq("usuario_id", usuario.id)
      .eq("grupo_id", grupoIdInformado)
      .eq("status", "ativo")
      .maybeSingle();

    return (vinculo?.grupo_id as string | undefined) ?? null;
  }

  const { data: gruposAtivos } = await db
    .from("membros")
    .select("grupo_id")
    .eq("usuario_id", usuario.id)
    .eq("status", "ativo")
    .limit(2);

  if (gruposAtivos && gruposAtivos.length === 1) {
    return (gruposAtivos[0].grupo_id as string) ?? null;
  }

  return null;
}

/**
 * POST /api/feedback
 * Registra um relato (erro, sugestão ou dúvida) enviado por usuário autenticado.
 */
export async function POST(request: Request) {
  const auth = await exigirSessao();
  if (!auth.ok) return auth.resposta;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("Corpo da requisição inválido.", 400, "json_invalido");
  }

  const parsed = criarFeedbackSchema.safeParse(body);
  if (!parsed.success) {
    const msg =
      parsed.error.issues[0]?.message ?? "Dados do relato inválidos.";
    return jsonErro(msg, 400, "dados_invalidos");
  }

  const db = getDb();
  const isSuperadmin =
    auth.dados.is_superadmin || auth.dados.is_superadmin_real;

  if (!isSuperadmin) {
    const ip = extrairIpRequisicao(request);
    const rlIp = await verificarRateLimitPersistente({
      chave: `feedback:ip:${ip}`,
      maxRequisicoes: 10,
      janelaMs: 60 * 60 * 1000,
    });
    if (!rlIp.permitido) {
      return jsonErro(
        "Muitos envios a partir deste dispositivo na última hora. Aguarde um pouco.",
        429,
        "muitos_envios",
      );
    }

    const umaHoraAtras = new Date(Date.now() - 60 * 60 * 1000).toISOString();

    const { count, error: countError } = await db
      .from("feedbacks")
      .select("id", { count: "exact", head: true })
      .eq("usuario_id", auth.dados.id)
      .gte("criado_em", umaHoraAtras);

    if (countError) {
      return jsonErro("Não foi possível verificar o limite de envios.", 500, "falha_banco");
    }

    if ((count ?? 0) >= LIMITE_ENVIOS_POR_HORA) {
      return jsonErro(
        `Você já enviou ${LIMITE_ENVIOS_POR_HORA} relatos na última hora. Aguarde um pouco para enviar outro.`,
        429,
        "muitos_envios",
      );
    }
  }

  const dados = parsed.data;
  const grupoId = await resolverGrupoDoUsuario(auth.dados, dados.grupo_id);
  const userAgentBruto = request.headers.get("user-agent")?.trim() ?? "";
  const userAgent = userAgentBruto ? userAgentBruto.slice(0, 300) : null;
  const printPath =
    dados.print_path &&
    dados.print_path.startsWith(`feedbacks/${auth.dados.id}/`)
      ? dados.print_path
      : null;
  const resumoLocal = resumirRelatoLocalmente(dados.mensagem);

  const { data: inserido, error: insertError } = await db
    .from("feedbacks")
    .insert({
      usuario_id: auth.dados.id,
      grupo_id: grupoId,
      tipo: dados.tipo,
      mensagem: dados.mensagem,
      resumo: resumoLocal,
      rota: dados.rota,
      rotas_recentes: dados.rotas_recentes,
      user_agent: userAgent,
      viewport: dados.viewport,
      pwa: dados.pwa,
      print_path: printPath,
      status: "novo",
    })
    .select("id")
    .single();

  if (insertError || !inserido) {
    return jsonErro("Não foi possível registrar seu relato.", 500, "falha_banco");
  }

  const feedbackId = inserido.id as string;

  if (dados.mensagem.length > 90) {
    after(async () => {
      const resumoIa = await gerarResumoRelatoIA(dados.mensagem);
      if (resumoIa && resumoIa !== resumoLocal) {
        await getDb()
          .from("feedbacks")
          .update({ resumo: resumoIa })
          .eq("id", feedbackId);
      }
    });
  }

  if (dados.tipo === "bug") {
    await registrarErroSistema({
      origem: "feedback_usuario",
      nivel: "erro",
      codigo: "FEEDBACK_ERRO",
      mensagem: dados.mensagem,
      detalheTecnico: printPath
        ? `Relato #${inserido.id as string} (com print anexado)`
        : `Relato #${inserido.id as string}`,
      rota: dados.rota,
      rotasRecentes: dados.rotas_recentes,
      ultimoUsuarioId: auth.dados.id,
      ultimoGrupoId: grupoId,
      userAgent,
      viewport: dados.viewport,
      pwa: dados.pwa,
    });
  }

  return jsonOk({ ok: true, id: inserido.id as string }, 201);
}
