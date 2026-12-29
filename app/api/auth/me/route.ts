import { connection } from "next/server";
import {
  resolverPermissoesGrupo,
  temPermissaoGestao,
} from "@/src/domain/permissoes";
import { extrairConfigGrupo } from "@/src/schemas/grupos";
import { ehModoJogadorSimulado } from "@/src/server/auth/sessao";
import { getDb } from "@/src/server/db";
import { exigirSessao, jsonErro, jsonOk } from "@/src/server/guards";

export async function GET() {
  await connection();

  const res = await exigirSessao({ permitirSenhaTemporaria: true });
  if (!res.ok) return res.resposta;

  const usuario = res.dados;

  const { data: membros, error } = await getDb()
    .from("membros")
    .select(
      "id, grupo_id, apelido, posicao, papel_adm, papel_fiscal, status, grupos!inner(id, nome, codigo_convite, fuso, config)",
    )
    .eq("usuario_id", usuario.id);

  if (error) {
    return jsonErro("falha_banco", 500);
  }

  const modoJogadorForcado = ehModoJogadorSimulado(usuario);

  return jsonOk({
    usuario,
    membros: (membros ?? []).map((m) => {
      const grupo = Array.isArray(m.grupos) ? m.grupos[0] : m.grupos;
      const papelAdm = modoJogadorForcado ? false : m.papel_adm;
      const papelFiscal = modoJogadorForcado
        ? false
        : papelAdm
          ? false
          : m.papel_fiscal;
      return {
        id: m.id,
        grupo_id: m.grupo_id,
        apelido: m.apelido,
        posicao: m.posicao,
        papel_adm: papelAdm,
        papel_fiscal: papelFiscal,
        status: m.status,
        grupo: grupo
          ? {
              id: grupo.id,
              nome: grupo.nome,
              fuso: grupo.fuso,
              codigo_convite:
                grupo &&
                temPermissaoGestao(
                  {
                    isSuperadmin: usuario.is_superadmin,
                    modoJogadorSimulado: modoJogadorForcado,
                    papelAdm,
                    papelFiscal,
                    permissoes: resolverPermissoesGrupo(
                      extrairConfigGrupo(grupo.config).permissoes,
                    ),
                  },
                  "grupo.convidar",
                )
                  ? grupo.codigo_convite
                  : undefined,
            }
          : null,
      };
    }),
  });
}
