import "server-only";
import { cache } from "react";
import { getDb } from "@/src/server/db";
import {
  ehModoJogadorSimulado,
  obterSessao,
  type UsuarioSessao,
} from "@/src/server/auth/sessao";
import { registrarAtividadeSuspeita } from "@/src/server/auth/ip-rate-limit";
import { agendarRegistroErroApi } from "@/src/server/radar-erros";
import {
  resolverPermissoesGrupo,
  temPermissaoGestao,
  temVisibilidadeJogador,
  type ChavePermissaoGestao,
  type ChavePermissaoJogador,
  type ContextoPermissaoGrupo,
  type PermissoesGrupoConfig,
} from "@/src/domain/permissoes";

export const HEADERS_SEM_CACHE = { "Cache-Control": "no-store" };

export function jsonOk(dados: unknown, status = 200): Response {
  return Response.json(dados, { status, headers: HEADERS_SEM_CACHE });
}

export function jsonErro(
  erro: string,
  status: number,
  codigo?: string,
  detalhe?: unknown,
): Response {
  const headers: Record<string, string> = { ...HEADERS_SEM_CACHE };

  if (status >= 500) {
    headers["x-radar-erro-registrado"] = "1";
    const stack = new Error(erro).stack;
    agendarRegistroErroApi({
      erro,
      codigo: codigo ?? String(status),
      detalhe,
      stack,
    });
  }

  return Response.json(
    { erro, codigo: codigo ?? String(status) },
    { status, headers },
  );
}

export interface MembroGrupo {
  id: string;
  usuario_id: string;
  grupo_id: string;
  apelido: string;
  posicao: "linha" | "goleiro";
  estrelas: number | null;
  papel_adm: boolean;
  papel_fiscal: boolean;
  tipo_cobranca?: "avulso" | "mensalista";
  status: "pendente" | "ativo" | "recusado" | "inativo";
}

type ResultadoGuard<T> = { ok: true; dados: T } | { ok: false; resposta: Response };

export async function exigirSessao(opcoes?: {
  permitirSenhaTemporaria?: boolean;
}): Promise<ResultadoGuard<UsuarioSessao>> {
  const sessao = await obterSessao();
  if (!sessao) {
    return { ok: false, resposta: jsonErro("nao_autenticado", 401) };
  }

  if (sessao.usuario.senha_temporaria && !opcoes?.permitirSenhaTemporaria) {
    return {
      ok: false,
      resposta: jsonErro("troca_senha_obrigatoria", 403),
    };
  }

  return { ok: true, dados: sessao.usuario };
}

export async function exigirSuperadmin(): Promise<ResultadoGuard<UsuarioSessao>> {
  const res = await exigirSessao();
  if (!res.ok) return res;

  if (!res.dados.is_superadmin) {
    registrarAtividadeSuspeita("acesso_superadmin_negado", {
      usuarioId: res.dados.id,
      modo: res.dados.modo_visualizacao,
    });
    return { ok: false, resposta: jsonErro("sem_permissao", 403) };
  }

  return res;
}

export const obterMembroDoGrupo = cache(
  async (grupoId: string, usuarioId: string): Promise<MembroGrupo | null> => {
    const { data: membro } = await getDb()
      .from("membros")
      .select(
        "id, usuario_id, grupo_id, apelido, posicao, estrelas, papel_adm, papel_fiscal, tipo_cobranca, status",
      )
      .eq("grupo_id", grupoId)
      .eq("usuario_id", usuarioId)
      .maybeSingle();

    return (membro as MembroGrupo | null) ?? null;
  },
);

export function verificarPermissaoMembro(
  usuario: UsuarioSessao,
  membroTipado: MembroGrupo | null,
  papel: "membro" | "fiscal" | "adm",
): ResultadoGuard<{ usuario: UsuarioSessao; membro: MembroGrupo | null }> {
  if (usuario.is_superadmin) {
    return { ok: true, dados: { usuario, membro: membroTipado } };
  }

  if (!membroTipado || membroTipado.status !== "ativo") {
    return { ok: false, resposta: jsonErro("sem_permissao", 403) };
  }

  // Quando Superadmin está em modo "jogador", zera papéis de gestão para não herdar privilégios de ADM/Fiscal.
  const membroEfetivo: MembroGrupo = ehModoJogadorSimulado(usuario)
    ? { ...membroTipado, papel_adm: false, papel_fiscal: false }
    : membroTipado;

  if (papel === "adm" && !membroEfetivo.papel_adm) {
    return { ok: false, resposta: jsonErro("sem_permissao", 403) };
  }

  if (
    papel === "fiscal" &&
    !membroEfetivo.papel_fiscal &&
    !membroEfetivo.papel_adm
  ) {
    return { ok: false, resposta: jsonErro("sem_permissao", 403) };
  }

  return { ok: true, dados: { usuario, membro: membroEfetivo } };
}

export async function exigirPermissaoGrupo(
  grupoId: string,
  papel: "membro" | "fiscal" | "adm",
): Promise<ResultadoGuard<{ usuario: UsuarioSessao; membro: MembroGrupo | null }>> {
  const res = await exigirSessao();
  if (!res.ok) return res;

  const usuario = res.dados;
  const [membroTipado, bloqueio] = await Promise.all([
    obterMembroDoGrupo(grupoId, usuario.id),
    obterBloqueioDoGrupo(grupoId),
  ]);
  if (bloqueio.bloqueado && (!usuario.is_superadmin || ehModoJogadorSimulado(usuario))) {
    return {
      ok: false,
      resposta: jsonErro(
        bloqueio.motivo
          ? `Grupo bloqueado: ${bloqueio.motivo}`
          : "Este grupo está temporariamente bloqueado.",
        403,
        "grupo_bloqueado",
      ),
    };
  }
  return verificarPermissaoMembro(usuario, membroTipado, papel);
}

const obterBloqueioDoGrupo = cache(
  async (
    grupoId: string,
  ): Promise<{ bloqueado: boolean; motivo: string | null }> => {
    const { data } = await getDb()
      .from("grupos")
      .select("bloqueado, bloqueado_motivo")
      .eq("id", grupoId)
      .maybeSingle();
    return {
      bloqueado: Boolean(data?.bloqueado),
      motivo: (data?.bloqueado_motivo as string | null) ?? null,
    };
  },
);

export const obterPermissoesDoGrupo = cache(
  async (grupoId: string): Promise<PermissoesGrupoConfig> => {
    const { data } = await getDb()
      .from("grupos")
      .select("config")
      .eq("id", grupoId)
      .maybeSingle();

    const cfgObj =
      data?.config && typeof data.config === "object" && !Array.isArray(data.config)
        ? (data.config as Record<string, unknown>)
        : {};
    return resolverPermissoesGrupo(cfgObj.permissoes);
  },
);

export function construirContextoPermissaoGrupo(
  usuario: UsuarioSessao,
  membroTipado: MembroGrupo | null,
  permissoes: PermissoesGrupoConfig,
): ContextoPermissaoGrupo {
  const modoJogador = ehModoJogadorSimulado(usuario);
  const membroEfetivo =
    modoJogador && membroTipado
      ? { ...membroTipado, papel_adm: false, papel_fiscal: false }
      : membroTipado;

  return {
    isSuperadmin: usuario.is_superadmin,
    modoJogadorSimulado: modoJogador,
    papelAdm: Boolean(membroEfetivo?.papel_adm),
    papelFiscal: Boolean(membroEfetivo?.papel_fiscal),
    permissoes,
  };
}

export function verificarPermissaoAcaoMembro(
  usuario: UsuarioSessao,
  membroTipado: MembroGrupo | null,
  permissoes: PermissoesGrupoConfig,
  chave: ChavePermissaoGestao,
): ResultadoGuard<{
  usuario: UsuarioSessao;
  membro: MembroGrupo | null;
  permissoes: PermissoesGrupoConfig;
}> {
  if (usuario.is_superadmin && !ehModoJogadorSimulado(usuario)) {
    return { ok: true, dados: { usuario, membro: membroTipado, permissoes } };
  }

  if (!membroTipado || membroTipado.status !== "ativo") {
    return { ok: false, resposta: jsonErro("sem_permissao", 403) };
  }

  const modoJogador = ehModoJogadorSimulado(usuario);
  const membroEfetivo: MembroGrupo = modoJogador
    ? { ...membroTipado, papel_adm: false, papel_fiscal: false }
    : membroTipado;

  const permitido = temPermissaoGestao(
    construirContextoPermissaoGrupo(usuario, membroEfetivo, permissoes),
    chave,
  );

  if (!permitido) {
    return { ok: false, resposta: jsonErro("sem_permissao", 403) };
  }

  return { ok: true, dados: { usuario, membro: membroEfetivo, permissoes } };
}

export async function exigirPermissaoAcao(
  grupoId: string,
  chave: ChavePermissaoGestao,
): Promise<
  ResultadoGuard<{
    usuario: UsuarioSessao;
    membro: MembroGrupo | null;
    permissoes: PermissoesGrupoConfig;
  }>
> {
  const res = await exigirSessao();
  if (!res.ok) return res;

  const usuario = res.dados;
  const [membroTipado, permissoes, bloqueio] = await Promise.all([
    obterMembroDoGrupo(grupoId, usuario.id),
    obterPermissoesDoGrupo(grupoId),
    obterBloqueioDoGrupo(grupoId),
  ]);
  if (bloqueio.bloqueado && (!usuario.is_superadmin || ehModoJogadorSimulado(usuario))) {
    return {
      ok: false,
      resposta: jsonErro(
        bloqueio.motivo
          ? `Grupo bloqueado: ${bloqueio.motivo}`
          : "Este grupo está temporariamente bloqueado.",
        403,
        "grupo_bloqueado",
      ),
    };
  }

  return verificarPermissaoAcaoMembro(usuario, membroTipado, permissoes, chave);
}

export async function exigirPermissaoAlgumaAcao(
  grupoId: string,
  chaves: ChavePermissaoGestao[],
): Promise<
  ResultadoGuard<{
    usuario: UsuarioSessao;
    membro: MembroGrupo | null;
    permissoes: PermissoesGrupoConfig;
    ctxPerm: ContextoPermissaoGrupo;
  }>
> {
  const res = await exigirSessao();
  if (!res.ok) return res;

  const usuario = res.dados;
  const [membroTipado, permissoes, bloqueio] = await Promise.all([
    obterMembroDoGrupo(grupoId, usuario.id),
    obterPermissoesDoGrupo(grupoId),
    obterBloqueioDoGrupo(grupoId),
  ]);
  if (bloqueio.bloqueado && (!usuario.is_superadmin || ehModoJogadorSimulado(usuario))) {
    return {
      ok: false,
      resposta: jsonErro(
        bloqueio.motivo
          ? `Grupo bloqueado: ${bloqueio.motivo}`
          : "Este grupo está temporariamente bloqueado.",
        403,
        "grupo_bloqueado",
      ),
    };
  }

  if (usuario.is_superadmin && !ehModoJogadorSimulado(usuario)) {
    return {
      ok: true,
      dados: {
        usuario,
        membro: membroTipado,
        permissoes,
        ctxPerm: construirContextoPermissaoGrupo(usuario, membroTipado, permissoes),
      },
    };
  }

  if (!membroTipado || membroTipado.status !== "ativo") {
    return { ok: false, resposta: jsonErro("sem_permissao", 403) };
  }

  const ctxPerm = construirContextoPermissaoGrupo(usuario, membroTipado, permissoes);
  if (!chaves.some((c) => temPermissaoGestao(ctxPerm, c))) {
    return { ok: false, resposta: jsonErro("sem_permissao", 403) };
  }

  const membroEfetivo = ctxPerm.modoJogadorSimulado
    ? { ...membroTipado, papel_adm: false, papel_fiscal: false }
    : membroTipado;

  return {
    ok: true,
    dados: { usuario, membro: membroEfetivo, permissoes, ctxPerm },
  };
}

export async function exigirVisibilidadeJogador(
  grupoId: string,
  chave: ChavePermissaoJogador,
): Promise<
  ResultadoGuard<{
    usuario: UsuarioSessao;
    membro: MembroGrupo | null;
    permissoes: PermissoesGrupoConfig;
    ctxPerm: ContextoPermissaoGrupo;
  }>
> {
  const res = await exigirSessao();
  if (!res.ok) return res;

  const usuario = res.dados;
  const [membroTipado, permissoes] = await Promise.all([
    obterMembroDoGrupo(grupoId, usuario.id),
    obterPermissoesDoGrupo(grupoId),
  ]);

  const modoJogador = ehModoJogadorSimulado(usuario);
  if (usuario.is_superadmin && !modoJogador) {
    return {
      ok: true,
      dados: {
        usuario,
        membro: membroTipado,
        permissoes,
        ctxPerm: construirContextoPermissaoGrupo(usuario, membroTipado, permissoes),
      },
    };
  }

  if (!membroTipado || membroTipado.status !== "ativo") {
    return { ok: false, resposta: jsonErro("sem_permissao", 403) };
  }

  const ctxPerm = construirContextoPermissaoGrupo(usuario, membroTipado, permissoes);
  if (!temVisibilidadeJogador(ctxPerm, chave)) {
    return {
      ok: false,
      resposta: jsonErro("Recurso desabilitado nas configurações do grupo.", 403, "oculto_grupo"),
    };
  }

  const membroEfetivo = modoJogador
    ? { ...membroTipado, papel_adm: false, papel_fiscal: false }
    : membroTipado;

  return {
    ok: true,
    dados: { usuario, membro: membroEfetivo, permissoes, ctxPerm },
  };
}
