import { after, connection } from "next/server";
import { z } from "zod";
import { getDb } from "@/src/server/db";
import { exigirSuperadmin, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import {
  gerarLinkWhatsapp,
  notificarComunicadoNovidadePush,
} from "@/src/server/notificacoes";

const criarComunicadoSchema = z.object({
  titulo: z
    .string()
    .trim()
    .min(3, "Informe um título (mínimo 3 caracteres).")
    .max(120, "Título muito longo."),
  mensagem: z
    .string()
    .trim()
    .min(10, "Descreva a novidade (mínimo 10 caracteres).")
    .max(1000, "Mensagem muito longa."),
  versao: z
    .string()
    .trim()
    .max(30)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  enviarPush: z.boolean().optional().default(false),
  pushTitulo: z.string().trim().max(80).optional(),
  pushMensagem: z.string().trim().max(160).optional(),
});

function textoWhatsappComunicado(c: {
  titulo: string;
  mensagem: string;
  versao: string | null;
}): string {
  const cabecalho = c.versao
    ? `⚽ *Novidade no app (${c.versao}): ${c.titulo}*`
    : `⚽ *Novidade no app: ${c.titulo}*`;
  return `${cabecalho}\n\n${c.mensagem}\n\nNão precisa baixar nem reinstalar nada: se o app já estiver aberto no celular, é só fechar e abrir de novo que a novidade já aparece!`;
}

export async function GET() {
  await connection();
  const auth = await exigirSuperadmin();
  if (!auth.ok) return auth.resposta;

  const db = getDb();
  const { data: comunicados, error } = await db
    .from("comunicados_sistema")
    .select("id, titulo, mensagem, versao, ativo, criado_em")
    .order("criado_em", { ascending: false })
    .limit(30);

  if (error) return jsonErro("falha_banco", 500);

  const ids = (comunicados ?? []).map((c) => c.id);
  const contagemLidos = new Map<string, number>();

  if (ids.length > 0) {
    const { data: lidos } = await db
      .from("comunicados_lidos")
      .select("comunicado_id")
      .in("comunicado_id", ids);

    for (const l of lidos ?? []) {
      contagemLidos.set(
        l.comunicado_id,
        (contagemLidos.get(l.comunicado_id) ?? 0) + 1,
      );
    }
  }

  return jsonOk({
    comunicados: (comunicados ?? []).map((c) => ({
      ...c,
      lidos: contagemLidos.get(c.id) ?? 0,
      whatsappUrl: gerarLinkWhatsapp(textoWhatsappComunicado(c)),
    })),
  });
}

export async function POST(request: Request) {
  const auth = await exigirSuperadmin();
  if (!auth.ok) return auth.resposta;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = criarComunicadoSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  const db = getDb();
  const { titulo, mensagem, versao, enviarPush, pushTitulo, pushMensagem } =
    parsed.data;

  const { data: criado, error } = await db
    .from("comunicados_sistema")
    .insert({
      titulo,
      mensagem,
      versao,
      ativo: true,
      criado_por: auth.dados.id,
    })
    .select("id, titulo, mensagem, versao, ativo, criado_em")
    .single();

  if (error || !criado) {
    return jsonErro("Não foi possível publicar a novidade.", 500, "falha_banco");
  }

  after(async () => {
    await registrarLog({
      usuarioId: auth.dados.id,
      acao: "comunicado_novidade_publicado",
      entidade: "comunicados_sistema",
      entidadeId: criado.id,
      depois: { titulo, versao, enviarPush },
    });

    if (enviarPush) {
      await notificarComunicadoNovidadePush({
        titulo: pushTitulo || `✨ ${titulo}`,
        mensagem: pushMensagem || mensagem,
        url: "/inicio",
      });
    }
  });

  return jsonOk(
    {
      ok: true,
      comunicado: {
        ...criado,
        lidos: 0,
        whatsappUrl: gerarLinkWhatsapp(textoWhatsappComunicado(criado)),
      },
    },
    201,
  );
}
