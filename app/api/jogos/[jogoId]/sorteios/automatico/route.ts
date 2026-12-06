import { calcularRodadaAtual } from "@/src/domain/cronograma";
import { formatarDataHoraFuso } from "@/src/domain/tempo";
import { getDb } from "@/src/server/db";
import {
  exigirSessao,
  jsonErro,
  jsonOk,
  obterMembroDoGrupo,
  verificarPermissaoMembro,
} from "@/src/server/guards";
import { gerarESalvarSorteioAutomaticoJogo } from "@/src/server/sorteio";
import { executarTickGrupo } from "@/src/server/tick";

export async function POST(
  _request: Request,
  context: { params: Promise<{ jogoId: string }> },
) {
  const { jogoId } = await context.params;
  const db = getDb();

  const [jogoRes, sessaoRes] = await Promise.all([
    db
      .from("jogos")
      .select("id, grupo_id, data_hora, status, grupos!inner(fuso, config)")
      .eq("id", jogoId)
      .maybeSingle(),
    exigirSessao(),
  ]);

  if (!sessaoRes.ok) return sessaoRes.resposta;
  const { data: jogo, error } = jogoRes;
  if (error) return jsonErro("falha_banco", 500);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  const agora = new Date();
  const [membro] = await Promise.all([
    obterMembroDoGrupo(jogo.grupo_id, sessaoRes.dados.id),
    executarTickGrupo(jogo.grupo_id, agora),
  ]);

  const auth = verificarPermissaoMembro(sessaoRes.dados, membro, "fiscal");
  if (!auth.ok) return auth.resposta;

  const grupo = Array.isArray(jogo.grupos) ? jogo.grupos[0] : jogo.grupos;
  const fuso = grupo?.fuso || "America/Sao_Paulo";
  const rodada = calcularRodadaAtual(
    new Date(jogo.data_hora),
    grupo?.config,
    fuso,
  );

  if (
    !auth.dados.usuario.is_superadmin &&
    agora.getTime() < rodada.dataHoraSorteio.getTime()
  ) {
    return jsonErro(
      `O sorteio automático só é liberado às ${rodada.horaSorteioConfigurada} do dia do jogo (a partir de ${formatarDataHoraFuso(rodada.dataHoraSorteio.toISOString(), fuso)}).`,
      409,
      "sorteio_antes_horario",
    );
  }

  const res = await gerarESalvarSorteioAutomaticoJogo({
    jogoId,
    grupoId: jogo.grupo_id,
    grupoConfig: grupo?.config,
    usuarioId: auth.dados.usuario.id,
    origem: "painel_gestao",
  });

  if (!res.ok) {
    return jsonErro(res.erro, res.statusHttp, res.codigo);
  }

  return jsonOk({ ok: true, ...res.avaliacao }, 201);
}
