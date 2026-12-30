import { connection } from "next/server";
import { obterSessao } from "@/src/server/auth/sessao";
import { getDb } from "@/src/server/db";
import {
  extrairIpRequisicao,
  verificarRateLimitMemoria,
} from "@/src/server/auth/ip-rate-limit";
import { jsonErro, jsonOk } from "@/src/server/guards";

export async function GET(
  request: Request,
  context: { params: Promise<{ codigoConvite: string }> },
) {
  await connection();

  const ip = extrairIpRequisicao(request);
  const rl = verificarRateLimitMemoria({
    chave: `convite:${ip}`,
    maxRequisicoes: 30,
    janelaMs: 5 * 60 * 1000,
  });
  if (!rl.permitido) {
    return jsonErro(
      "Muitas consultas de convite. Aguarde alguns minutos.",
      429,
      "muitas_tentativas",
    );
  }

  const { codigoConvite } = await context.params;
  const db = getDb();

  const [{ data: grupo, error }, sessao] = await Promise.all([
    db
      .from("grupos")
      .select("id, nome, bloqueado")
      .eq("codigo_convite", codigoConvite)
      .maybeSingle(),
    obterSessao().catch(() => null),
  ]);

  if (error) {
    return jsonErro("falha_banco", 500);
  }
  if (!grupo) {
    return jsonErro("convite_invalido", 404);
  }
  if (grupo.bloqueado) {
    return jsonErro(
      "Este grupo está temporariamente bloqueado.",
      403,
      "grupo_bloqueado",
    );
  }

  let usuarioLogado: {
    id: string;
    nome: string;
    isSuperadmin: boolean;
  } | null = null;
  let statusMembro: "ativo" | "pendente" | "recusado" | "inativo" | null = null;

  if (sessao && !sessao.usuario.senha_temporaria) {
    usuarioLogado = {
      id: sessao.usuario.id,
      nome: sessao.usuario.nome,
      isSuperadmin: sessao.usuario.is_superadmin,
    };

    const { data: membro } = await db
      .from("membros")
      .select("status")
      .eq("grupo_id", grupo.id)
      .eq("usuario_id", sessao.usuario.id)
      .maybeSingle();

    statusMembro =
      (membro?.status as
        | "ativo"
        | "pendente"
        | "recusado"
        | "inativo"
        | undefined) ?? null;
  }

  return jsonOk({ grupo, usuarioLogado, statusMembro });
}
