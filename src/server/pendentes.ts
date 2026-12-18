import "server-only";
import { getDb } from "@/src/server/db";
import {
  ehModoJogadorSimulado,
  type UsuarioSessao,
} from "@/src/server/auth/sessao";
import {
  resolverPermissoesGrupo,
  temPermissaoGestao,
} from "@/src/domain/permissoes";

export interface PendenteResumo {
  id: string;
  grupo_id: string;
  grupo_nome: string;
  apelido: string;
  posicao: "linha" | "goleiro";
  criado_em: string;
  usuario: {
    id: string;
    nome: string;
    telefone: string;
    email: string | null;
  };
}

/**
 * Lista todos os cadastros pendentes de aprovação dos grupos em que o usuário
 * tem permissão de gestão (ADM, fiscal ou superadmin).
 */
export async function listarPendentesDoUsuario(
  usuario: Pick<
    UsuarioSessao,
    "id" | "is_superadmin" | "is_superadmin_real" | "modo_visualizacao"
  >,
): Promise<PendenteResumo[]> {
  if (ehModoJogadorSimulado(usuario)) {
    return [];
  }

  const db = getDb();

  let grupoIdsPermitidos: string[] | null = null;

  if (!usuario.is_superadmin) {
    const { data: meusGrupos, error: erroGrupos } = await db
      .from("membros")
      .select("grupo_id, papel_adm, papel_fiscal, grupos!inner(config)")
      .eq("usuario_id", usuario.id)
      .eq("status", "ativo")
      .or("papel_adm.eq.true,papel_fiscal.eq.true");

    if (erroGrupos || !meusGrupos || meusGrupos.length === 0) {
      return [];
    }

    grupoIdsPermitidos = meusGrupos
      .filter((m) => {
        const g = Array.isArray(m.grupos) ? m.grupos[0] : m.grupos;
        const cfgObj =
          g?.config && typeof g.config === "object" && !Array.isArray(g.config)
            ? (g.config as Record<string, unknown>)
            : {};
        return temPermissaoGestao(
          {
            papelAdm: Boolean(m.papel_adm),
            papelFiscal: Boolean(m.papel_fiscal),
            permissoes: resolverPermissoesGrupo(cfgObj.permissoes),
          },
          "pend.gerenciar",
        );
      })
      .map((m) => m.grupo_id);

    if (grupoIdsPermitidos.length === 0) {
      return [];
    }
  }

  let query = db
    .from("membros")
    .select(
      "id, grupo_id, apelido, posicao, criado_em, grupos!inner(id, nome), usuarios!inner(id, nome, telefone, email)",
    )
    .eq("status", "pendente")
    .is("adiado_em", null)
    .order("criado_em", { ascending: true });

  if (grupoIdsPermitidos) {
    query = query.in("grupo_id", grupoIdsPermitidos);
  }

  const { data, error } = await query;
  if (error || !data) return [];

  return data.map((item) => {
    const g = Array.isArray(item.grupos) ? item.grupos[0] : item.grupos;
    const u = Array.isArray(item.usuarios) ? item.usuarios[0] : item.usuarios;

    return {
      id: item.id,
      grupo_id: item.grupo_id,
      grupo_nome: g?.nome ?? "Grupo",
      apelido: item.apelido,
      posicao: item.posicao as "linha" | "goleiro",
      criado_em: item.criado_em,
      usuario: {
        id: u.id,
        nome: u.nome,
        telefone: u.telefone,
        email: u.email,
      },
    };
  });
}
