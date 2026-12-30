import "server-only";
import { cache } from "react";
import {
  resolverPermissoesGrupo,
  temPermissaoGestao,
} from "@/src/domain/permissoes";
import {
  calcularSituacaoPlano,
  obterPermissoesPlano,
  type PermissoesPlanoGrupo,
  type SituacaoPlanoGrupo,
} from "@/src/domain/planos";
import {
  extrairConfigGrupo,
  type GrupoConfigDados,
} from "@/src/schemas/grupos";
import {
  ehModoJogadorSimulado,
  type UsuarioSessao,
} from "@/src/server/auth/sessao";
import { getDb } from "@/src/server/db";
import { planosBloqueioEstaAtivo } from "@/src/server/planos";

export interface GrupoUsuarioResumo {
  id: string;
  nome: string;
  fuso: string;
  criado_em: string;
  config: GrupoConfigDados;
  codigo_convite?: string;
  papel_adm: boolean;
  papel_fiscal: boolean;
  is_superadmin?: boolean;
  apelido?: string;
  posicao?: "linha" | "goleiro";
  situacaoPlano: SituacaoPlanoGrupo;
  permissoesPlano: PermissoesPlanoGrupo;
}

function resolverPlanoParaContexto(rawGrupo: Record<string, unknown>) {
  const bloqueioAtivo = planosBloqueioEstaAtivo();
  const situacaoRaw = calcularSituacaoPlano({
    plano: (rawGrupo.plano as string | null) ?? null,
    plano_status: (rawGrupo.plano_status as string | null) ?? null,
    trial_ate: (rawGrupo.trial_ate as string | null) ?? null,
    plano_valido_ate: (rawGrupo.plano_valido_ate as string | null) ?? null,
  });

  if (!bloqueioAtivo) {
    return {
      situacaoPlano: { ...situacaoRaw, listaBloqueada: false },
      permissoesPlano: obterPermissoesPlano("pro"),
    };
  }

  return {
    situacaoPlano: situacaoRaw,
    permissoesPlano: obterPermissoesPlano(situacaoRaw.planoEfetivo),
  };
}

const buscarGruposPorUsuario = cache(
  async (
    usuarioId: string,
    isSuperadmin: boolean,
    modoJogadorForcado: boolean,
  ): Promise<GrupoUsuarioResumo[]> => {
    const db = getDb();

    if (isSuperadmin) {
      const { data, error } = await db
        .from("grupos")
        .select(
          "id, nome, codigo_convite, fuso, config, criado_em, plano, plano_status, trial_ate, plano_valido_ate",
        )
        .order("criado_em", { ascending: false });

      if (error || !data) {
        throw new Error("falha_banco");
      }

      return data.map((g) => ({
        id: g.id as string,
        nome: g.nome as string,
        fuso: (g.fuso as string) || "America/Sao_Paulo",
        criado_em: g.criado_em as string,
        config: extrairConfigGrupo(g.config),
        codigo_convite: (g.codigo_convite as string | null) ?? undefined,
        papel_adm: true,
        papel_fiscal: false,
        is_superadmin: true,
        ...resolverPlanoParaContexto(g as Record<string, unknown>),
      }));
    }

    const { data, error } = await db
      .from("membros")
      .select(
        "papel_adm, papel_fiscal, apelido, posicao, grupos!inner(id, nome, codigo_convite, fuso, config, criado_em, plano, plano_status, trial_ate, plano_valido_ate)",
      )
      .eq("usuario_id", usuarioId)
      .eq("status", "ativo");

    if (error || !data) {
      throw new Error("falha_banco");
    }

    return data.map((item) => {
      const g = Array.isArray(item.grupos) ? item.grupos[0] : item.grupos;
      const papelAdm = modoJogadorForcado ? false : Boolean(item.papel_adm);
      const papelFiscal = modoJogadorForcado
        ? false
        : papelAdm
          ? false
          : Boolean(item.papel_fiscal);

      const config = extrairConfigGrupo(g.config);
      const podeConvidar = temPermissaoGestao(
        {
          isSuperadmin: false,
          modoJogadorSimulado: modoJogadorForcado,
          papelAdm,
          papelFiscal,
          permissoes: resolverPermissoesGrupo(config.permissoes),
        },
        "grupo.convidar",
      );

      return {
        id: g.id as string,
        nome: g.nome as string,
        fuso: (g.fuso as string) || "America/Sao_Paulo",
        criado_em: g.criado_em as string,
        config,
        codigo_convite: podeConvidar
          ? ((g.codigo_convite as string | null) ?? undefined)
          : undefined,
        papel_adm: papelAdm,
        papel_fiscal: papelFiscal,
        apelido: item.apelido as string | undefined,
        posicao: item.posicao as "linha" | "goleiro" | undefined,
        ...resolverPlanoParaContexto(g as Record<string, unknown>),
      };
    });
  },
);

/**
 * Lista os grupos ativos do usuário (ou todos se superadmin), deduplicado por request via React.cache.
 */
export async function listarGruposDoUsuario(
  usuario: Pick<
    UsuarioSessao,
    "id" | "is_superadmin" | "is_superadmin_real" | "modo_visualizacao"
  >,
): Promise<GrupoUsuarioResumo[]> {
  return buscarGruposPorUsuario(
    usuario.id,
    usuario.is_superadmin,
    ehModoJogadorSimulado(usuario),
  );
}
