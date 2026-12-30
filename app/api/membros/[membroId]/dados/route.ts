import { atualizarDadosMembroSchema } from "@/src/schemas/membros";
import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import { marcarSorteioDesatualizadoSeConfirmado } from "@/src/server/sorteio";

/**
 * PATCH /api/membros/[membroId]/dados
 * Permite ao ADM do grupo ou Superadmin editar nome de cadastro, apelido, telefone e posição de um membro.
 * Se alterar a posição, atualiza também eventual inscrição ativa em jogo não encerrado.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ membroId: string }> },
) {
  const { membroId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = atualizarDadosMembroSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  const db = getDb();
  const { data: alvo, error: erroBusca } = await db
    .from("membros")
    .select(
      "id, grupo_id, usuario_id, apelido, posicao, status, papel_adm, usuarios!inner(id, nome, telefone, status, is_superadmin)",
    )
    .eq("id", membroId)
    .maybeSingle();

  if (erroBusca) return jsonErro("falha_banco", 500);
  if (!alvo) return jsonErro("membro_nao_encontrado", 404);

  const auth = await exigirPermissaoAcao(alvo.grupo_id, "mem.editar");
  if (!auth.ok) return auth.resposta;

  const usuarioAlvo = Array.isArray(alvo.usuarios)
    ? alvo.usuarios[0]
    : alvo.usuarios;

  if (!usuarioAlvo) return jsonErro("usuario_nao_encontrado", 404);

  if (usuarioAlvo.status === "bloqueado") {
    return jsonErro(
      "Não é possível editar dados de uma conta bloqueada ou anonimizada.",
      409,
      "usuario_bloqueado",
    );
  }

  if (usuarioAlvo.is_superadmin && !auth.dados.usuario.is_superadmin) {
    return jsonErro(
      "Apenas um superadmin pode editar os dados de outro superadmin.",
      403,
      "sem_permissao",
    );
  }

  if (
    alvo.papel_adm &&
    !auth.dados.usuario.is_superadmin &&
    !auth.dados.membro?.papel_adm
  ) {
    return jsonErro(
      "Apenas um ADM do grupo ou Superadmin pode editar os dados de outro ADM.",
      403,
      "sem_permissao",
    );
  }

  const novoNome = parsed.data.nome ?? usuarioAlvo.nome;
  const novoTelefone = parsed.data.telefone ?? usuarioAlvo.telefone;
  const novoApelido = parsed.data.apelido ?? alvo.apelido;
  const novaPosicao = parsed.data.posicao ?? (alvo.posicao as "linha" | "goleiro");

  const mudouNome = novoNome !== usuarioAlvo.nome;
  const mudouTelefone = novoTelefone !== usuarioAlvo.telefone;
  const mudouApelido = novoApelido !== alvo.apelido;
  const mudouPosicao = novaPosicao !== alvo.posicao;

  if (
    (mudouNome || mudouTelefone) &&
    !auth.dados.usuario.is_superadmin
  ) {
    const { data: outrosVinculos } = await db
      .from("membros")
      .select("id")
      .eq("usuario_id", alvo.usuario_id)
      .neq("grupo_id", alvo.grupo_id)
      .in("status", ["ativo", "pendente"])
      .limit(1);

    if (outrosVinculos && outrosVinculos.length > 0) {
      return jsonErro(
        "Este jogador também participa de outro grupo. Por segurança, apenas o Superadmin pode alterar nome ou telefone global desta conta.",
        403,
        "conta_multi_grupo",
      );
    }
  }

  if (!mudouNome && !mudouTelefone && !mudouApelido && !mudouPosicao) {
    return jsonOk({
      ok: true,
      nome: novoNome,
      telefone: novoTelefone,
      apelido: novoApelido,
      posicao: novaPosicao,
    });
  }

  // Valida unicidade do telefone antes de atualizar usuarios
  if (mudouTelefone) {
    const { data: existente } = await db
      .from("usuarios")
      .select("id")
      .eq("telefone", novoTelefone)
      .neq("id", alvo.usuario_id)
      .maybeSingle();

    if (existente) {
      return jsonErro(
        "Já existe outra conta cadastrada com este telefone.",
        409,
        "telefone_em_uso",
      );
    }
  }

  if (mudouNome || mudouTelefone) {
    const updateUsuario: Record<string, unknown> = {};
    if (mudouNome) updateUsuario.nome = novoNome;
    if (mudouTelefone) updateUsuario.telefone = novoTelefone;

    const { error: erroUpdateUsuario } = await db
      .from("usuarios")
      .update(updateUsuario)
      .eq("id", alvo.usuario_id);

    if (erroUpdateUsuario) {
      if (erroUpdateUsuario.code === "23505") {
        return jsonErro(
          "Já existe outra conta cadastrada com este telefone.",
          409,
          "telefone_em_uso",
        );
      }
      return jsonErro("falha_banco", 500);
    }
  }

  if (mudouApelido || mudouPosicao) {
    const updateMembro: Record<string, unknown> = {};
    if (mudouApelido) updateMembro.apelido = novoApelido;
    if (mudouPosicao) updateMembro.posicao = novaPosicao;

    const { error: erroUpdateMembro } = await db
      .from("membros")
      .update(updateMembro)
      .eq("id", membroId);

    if (erroUpdateMembro) return jsonErro("falha_banco", 500);
  }

  // Se a posição mudou, sincroniza eventual inscrição ativa em jogo não encerrado
  if (mudouPosicao) {
    const { data: inscricoesAtivas } = await db
      .from("inscricoes")
      .select("id, jogo_id, tipo, jogos!inner(status)")
      .eq("membro_id", membroId)
      .eq("situacao", "ativa")
      .in("jogos.status", ["agendado", "aberto", "fechado", "sorteado"]);

    for (const insc of inscricoesAtivas ?? []) {
      await db
        .from("inscricoes")
        .update({ posicao: novaPosicao })
        .eq("id", insc.id);

      if (insc.tipo === "titular") {
        await marcarSorteioDesatualizadoSeConfirmado(
          insc.jogo_id as string,
          alvo.grupo_id,
          auth.dados.usuario.id,
        );
      }
    }
  }

  await registrarLog({
    grupoId: alvo.grupo_id,
    usuarioId: auth.dados.usuario.id,
    acao: "dados_membro_atualizados",
    entidade: "membros",
    entidadeId: membroId,
    antes: {
      nome: usuarioAlvo.nome,
      telefone: usuarioAlvo.telefone,
      apelido: alvo.apelido,
      posicao: alvo.posicao,
    },
    depois: {
      nome: novoNome,
      telefone: novoTelefone,
      apelido: novoApelido,
      posicao: novaPosicao,
    },
  });

  return jsonOk({
    ok: true,
    nome: novoNome,
    telefone: novoTelefone,
    apelido: novoApelido,
    posicao: novaPosicao,
  });
}
