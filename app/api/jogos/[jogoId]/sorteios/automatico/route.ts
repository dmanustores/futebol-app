import { after } from "next/server";
import {
  calcularRodadaAtual,
  podeIniciarSorteioAutomatico,
} from "@/src/domain/cronograma";
import { ehStatusPagamentoRegular } from "@/src/domain/pagamento";
import { extrairConfigSorteio } from "@/src/domain/sorteio/tipos";
import { calcularLimitesListaGrupo } from "@/src/schemas/grupos";
import { sortearAutomaticoSchema } from "@/src/schemas/sorteio";
import { getDb } from "@/src/server/db";
import {
  exigirSessao,
  jsonErro,
  jsonOk,
  obterMembroDoGrupo,
  obterPermissoesDoGrupo,
  verificarPermissaoAcaoMembro,
} from "@/src/server/guards";
import {
  contarSuplentesElegiveisParaSorteio,
  exigirNenhumaPartidaIniciada,
  gerarESalvarSorteioAutomaticoJogo,
  obterTitularesParaSorteio,
} from "@/src/server/sorteio";

export async function POST(
  request: Request,
  context: { params: Promise<{ jogoId: string }> },
) {
  const { jogoId } = await context.params;
  const db = getDb();

  let bodyRaw: unknown = {};
  try {
    const raw = await request.text();
    if (raw.trim()) {
      bodyRaw = JSON.parse(raw);
    }
  } catch {
    return jsonErro("JSON inválido.", 400, "json_invalido");
  }

  const parsed = sortearAutomaticoSchema.safeParse(bodyRaw);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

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

  const [membro, permissoesGrupo, travaPartida, titulares] = await Promise.all([
    obterMembroDoGrupo(jogo.grupo_id, sessaoRes.dados.id),
    obterPermissoesDoGrupo(jogo.grupo_id),
    exigirNenhumaPartidaIniciada(jogoId),
    obterTitularesParaSorteio(jogoId),
  ]);

  const auth = verificarPermissaoAcaoMembro(
    sessaoRes.dados,
    membro,
    permissoesGrupo,
    "sorteio.gerenciar",
  );
  if (!auth.ok) return auth.resposta;
  if (!travaPartida.ok) return travaPartida.resposta;

  const grupo = Array.isArray(jogo.grupos) ? jogo.grupos[0] : jogo.grupos;
  const fuso = grupo?.fuso || "America/Sao_Paulo";
  const agora = new Date();
  const rodada = calcularRodadaAtual(
    new Date(jogo.data_hora),
    grupo?.config,
    fuso,
  );
  const limites = calcularLimitesListaGrupo(grupo?.config);

  if (!auth.dados.usuario.is_superadmin) {
    const titularesIrregulares = titulares.filter(
      (t) => !ehStatusPagamentoRegular(t.status_pagamento),
    ).length;
    const suplentesElegiveis = await contarSuplentesElegiveisParaSorteio(jogoId);
    const cfgObjGrupo =
      grupo?.config &&
      typeof grupo.config === "object" &&
      !Array.isArray(grupo.config)
        ? (grupo.config as {
            mp_pix_ativo?: boolean;
            formas_pagamento_aceitas?: string[];
          })
        : {};
    const aceitaPix =
      Boolean(cfgObjGrupo.mp_pix_ativo) ||
      (cfgObjGrupo.formas_pagamento_aceitas ?? ["pix"]).includes("pix");
    const estadoHorario = podeIniciarSorteioAutomatico({
      agora,
      aceitaPix,
      dataHoraPrazoPagamento: rodada.dataHoraPrazoPagamento,
      dataHoraSorteio: rodada.dataHoraSorteio,
      titularesAtivos: titulares.length,
      vagasTitulares: limites.vagasTitulares,
      titularesIrregulares,
      suplentesElegiveis,
    });
    if (!estadoHorario.liberado) {
      return jsonErro(
        "O sorteio automático só é liberado após o horário configurado ou quando a lista estiver completa e paga.",
        403,
        "sorteio_horario_bloqueado",
      );
    }
  }

  let titularesParaSortear = titulares;
  let goleirosFixos = parsed.data.goleirosFixos;

  if (parsed.data.excluirInscricaoIds !== undefined) {
    const excluidos = new Set(parsed.data.excluirInscricaoIds);
    if (excluidos.size > 0) {
      titularesParaSortear = titulares.filter(
        (t) => !excluidos.has(t.inscricaoId),
      );
    }
  } else {
    // Ao refazer sorteio diretamente na tela /times, preserva eventual filtro de faltantes ou modo goleiros fixos
    const { data: ultimoSort } = await db
      .from("sorteios")
      .select("id, permitir_incompleto, goleiros_fixos")
      .eq("jogo_id", jogoId)
      .order("versao", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (goleirosFixos === undefined && ultimoSort?.goleiros_fixos) {
      goleirosFixos = true;
    }

    if (ultimoSort?.permitir_incompleto || ultimoSort?.goleiros_fixos) {
      const { data: alocAnt } = await db
        .from("sorteio_alocacoes")
        .select("inscricao_id")
        .eq("sorteio_id", ultimoSort.id);
      const idsAnteriores = new Set(
        (alocAnt ?? []).map((a) => a.inscricao_id as string),
      );
      if (idsAnteriores.size > 0 && idsAnteriores.size < titulares.length) {
        titularesParaSortear = titulares.filter((t) =>
          idsAnteriores.has(t.inscricaoId),
        );
      }
    }
  }

  const usarGoleirosFixos = Boolean(goleirosFixos);
  const configSorteio = extrairConfigSorteio(grupo?.config);
  const vagasParaModo = usarGoleirosFixos
    ? 2 + configSorteio.quantidadeTimes * configSorteio.jogadoresLinhaPorTime
    : limites.vagasTitulares;

  const permitirIncompleto =
    parsed.data.permitirIncompleto || titularesParaSortear.length < vagasParaModo;

  const res = await gerarESalvarSorteioAutomaticoJogo({
    jogoId,
    grupoId: jogo.grupo_id,
    grupoConfig: grupo?.config,
    usuarioId: auth.dados.usuario.id,
    origem: "painel_gestao",
    titularesPreCarregados: titularesParaSortear,
    incluirAvaliacao: false,
    permitirIncompleto,
    goleirosFixos: usarGoleirosFixos,
    agendarLog: (tarefa) => {
      try {
        after(async () => {
          try {
            await tarefa();
          } catch (err) {
            console.error("[SORTEIO] Falha ao gravar log em background:", err);
          }
        });
      } catch {
        void tarefa();
      }
    },
  });

  if (!res.ok) {
    return jsonErro(res.erro, res.statusHttp, res.codigo);
  }

  if (
    jogo.status === "aberto" &&
    (agora.getTime() >= rodada.dataHoraFechamentoLista.getTime() ||
      agora.getTime() >= rodada.dataHoraSorteio.getTime())
  ) {
    await db
      .from("jogos")
      .update({ status: "fechado" })
      .eq("id", jogoId)
      .eq("status", "aberto");
  }

  return jsonOk(
    {
      ok: true,
      sorteioId: res.sorteioId,
      versao: res.versao,
      sorteio: { id: res.sorteioId, versao: res.versao },
    },
    201,
  );
}
