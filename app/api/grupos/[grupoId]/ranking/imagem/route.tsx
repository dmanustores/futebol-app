import { ImageResponse } from "next/og";
import { connection } from "next/server";
import { z } from "zod";
import { extrairDataJogoLocal } from "@/src/domain/estatisticas";
import {
  ABAS_RANKING,
  PERIODOS_RANKING,
  agruparEstatisticasPorMembro,
  calcularRankingAba,
  obterDataCortePeriodo,
  type AbaRanking,
  type PeriodoRanking,
  type RegistroRodadaEntrada,
} from "@/src/domain/ranking";
import { getDb } from "@/src/server/db";
import { exigirVisibilidadeJogador, jsonErro } from "@/src/server/guards";

const querySchema = z.object({
  periodo: z
    .enum(["temporada", "semestre", "mes", "ultima_rodada", "total"])
    .default("temporada"),
  aba: z
    .enum([
      "gols",
      "assistencias",
      "participacoes",
      "vitorias",
      "aproveitamento",
      "presenca",
      "goleiros",
    ])
    .default("gols"),
});

export async function GET(
  request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  await connection();
  const { grupoId } = await context.params;

  const auth = await exigirVisibilidadeJogador(grupoId, "jog.ranking");
  if (!auth.ok) return auth.resposta;

  const url = new URL(request.url);
  const parsed = querySchema.safeParse({
    periodo: url.searchParams.get("periodo") ?? "temporada",
    aba: url.searchParams.get("aba") ?? "gols",
  });

  const periodo: PeriodoRanking = parsed.success
    ? parsed.data.periodo
    : "temporada";
  const aba: AbaRanking = parsed.success ? parsed.data.aba : "gols";

  const db = getDb();
  const [grupoRes, membrosRes] = await Promise.all([
    db.from("grupos").select("id, nome, fuso").eq("id", grupoId).maybeSingle(),
    db
      .from("membros")
      .select("id, apelido, posicao, mostrar_no_ranking, numero_camisa")
      .eq("grupo_id", grupoId)
      .eq("status", "ativo"),
  ]);

  if (grupoRes.error || !grupoRes.data) {
    return jsonErro("Grupo não encontrado.", 404);
  }

  const fuso = (grupoRes.data.fuso as string | null) || "America/Sao_Paulo";
  const dataCorte = obterDataCortePeriodo(periodo, new Date(), fuso);

  const membrosMap = new Map<
    string,
    {
      apelido: string;
      posicao: "linha" | "goleiro";
      mostrarNoRanking: boolean;
      numeroCamisa: number | null;
    }
  >();

  for (const m of membrosRes.data ?? []) {
    membrosMap.set(m.id as string, {
      apelido: m.apelido as string,
      posicao: m.posicao === "goleiro" ? "goleiro" : "linha",
      mostrarNoRanking:
        typeof m.mostrar_no_ranking === "boolean" ? m.mostrar_no_ranking : true,
      numeroCamisa: typeof m.numero_camisa === "number" ? m.numero_camisa : null,
    });
  }

  let queryStats = db
    .from("estatisticas_rodada")
    .select(
      "membro_id, data_jogo, papel, partidas, vitorias, empates, derrotas, gols, assistencias, gols_sofridos",
    )
    .eq("grupo_id", grupoId)
    .order("data_jogo", { ascending: false });

  if (dataCorte) {
    queryStats = queryStats.gte("data_jogo", dataCorte);
  }

  const [statsRes, jogosPresencaRes] = await Promise.all([
    queryStats,
    db
      .from("jogos")
      .select("data_hora")
      .eq("grupo_id", grupoId)
      .eq("ranking_modo", "apenas_presenca")
      .neq("status", "cancelado"),
  ]);
  const datasApenasPresenca = new Set(
    (jogosPresencaRes.data ?? []).map((j) =>
      extrairDataJogoLocal(j.data_hora as string, fuso),
    ),
  );
  const registros: RegistroRodadaEntrada[] = [];
  const datas = new Set<string>();

  if (!statsRes.error && statsRes.data && statsRes.data.length > 0) {
    const ultimaData = statsRes.data[0].data_jogo as string;
    const linhas =
      periodo === "ultima_rodada"
        ? statsRes.data.filter((r) => r.data_jogo === ultimaData)
        : statsRes.data;

    for (const r of linhas) {
      const m = membrosMap.get(r.membro_id as string);
      if (!m || !m.mostrarNoRanking) continue;
      const partidas = Number(r.partidas) || 0;
      const ehPresenca = datasApenasPresenca.has(r.data_jogo as string);
      if (partidas <= 0 && !ehPresenca) continue;
      datas.add(r.data_jogo as string);
      registros.push({
        membroId: r.membro_id as string,
        apelido: m.apelido,
        posicaoCadastro: m.posicao,
        numeroCamisa: m.numeroCamisa,
        dataJogo: r.data_jogo as string,
        papel: r.papel === "goleiro" ? "goleiro" : "linha",
        partidas,
        vitorias: Number(r.vitorias) || 0,
        empates: Number(r.empates) || 0,
        derrotas: Number(r.derrotas) || 0,
        gols: Number(r.gols) || 0,
        assistencias: Number(r.assistencias) || 0,
        golsSofridos: Number(r.gols_sofridos) || 0,
        apenasPresenca: ehPresenca,
      });
    }
  }

  const jogadores = agruparEstatisticasPorMembro(registros);
  const resAba = calcularRankingAba({
    jogadores,
    aba,
    totalRodadasGrupo: datas.size,
  });

  const abaMeta = ABAS_RANKING.find((a) => a.id === aba) ?? ABAS_RANKING[0];
  const periodoMeta =
    PERIODOS_RANKING.find((p) => p.id === periodo) ?? PERIODOS_RANKING[0];
  const ano = new Date().getFullYear();
  const periodoLabel =
    periodo === "temporada" ? `Temporada ${ano}` : periodoMeta.label;
  const top5 = resAba.elegiveis.slice(0, 5);

  const formatarValor = (v: number) => {
    if (aba === "goleiros") return v.toFixed(2).replace(".", ",");
    if (aba === "aproveitamento") return `${v}%`;
    return String(v);
  };

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px",
          background:
            "linear-gradient(145deg, #021849 0%, #072663 55%, #021438 100%)",
          color: "#ffffff",
          fontFamily: "sans-serif",
        }}
      >
        {/* Cabeçalho */}
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span
            style={{
              fontSize: "24px",
              fontWeight: 800,
              letterSpacing: "4px",
              color: "#38c6ff",
            }}
          >
            PENEIRA FC · RANKING {abaMeta.label.toUpperCase()}
          </span>
          <span
            style={{
              fontSize: "48px",
              fontWeight: 900,
              marginTop: "10px",
            }}
          >
            {grupoRes.data.nome}
          </span>
          <span
            style={{
              fontSize: "26px",
              color: "#c5d5e9",
              marginTop: "8px",
            }}
          >
            {periodoLabel} · {datas.size}{" "}
            {datas.size === 1 ? "rodada" : "rodadas"}
          </span>
        </div>

        {/* Lista Top 5 */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "18px",
            marginTop: "24px",
            marginBottom: "24px",
          }}
        >
          {top5.length === 0 ? (
            <div
              style={{
                display: "flex",
                padding: "48px",
                borderRadius: "28px",
                border: "2px solid rgba(255,255,255,0.14)",
                backgroundColor: "rgba(255,255,255,0.06)",
                fontSize: "28px",
                color: "#c5d5e9",
              }}
            >
              Sem dados suficientes neste período.
            </div>
          ) : (
            top5.map((item) => {
              const ehLider = item.posicaoRanking === 1;
              return (
                <div
                  key={item.membroId}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "24px 30px",
                    borderRadius: "26px",
                    border: ehLider
                      ? "2px solid rgba(56,198,255,0.65)"
                      : "2px solid rgba(255,255,255,0.14)",
                    backgroundColor: ehLider
                      ? "rgba(0,102,230,0.35)"
                      : "rgba(255,255,255,0.08)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "24px",
                    }}
                  >
                    <div
                      style={{
                        width: "64px",
                        height: "64px",
                        borderRadius: "18px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: ehLider
                          ? "#0066e6"
                          : "rgba(255,255,255,0.12)",
                        fontSize: "28px",
                        fontWeight: 900,
                        color: "#ffffff",
                      }}
                    >
                      {item.posicaoRanking}º
                    </div>
                    <div style={{ display: "flex", flexDirection: "column" }}>
                      <span style={{ fontSize: "34px", fontWeight: 900 }}>
                        {item.apelido}
                      </span>
                      <span
                        style={{
                          fontSize: "22px",
                          color: "#c5d5e9",
                          marginTop: "4px",
                        }}
                      >
                        {item.rodadas} rod. · {item.partidas}J · {item.gols}G ·{" "}
                        {item.assistencias}A · {item.vitorias}V
                      </span>
                    </div>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "flex-end",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "44px",
                        fontWeight: 900,
                        color: "#38c6ff",
                      }}
                    >
                      {formatarValor(item.valorPrincipal)}
                    </span>
                    <span
                      style={{
                        fontSize: "18px",
                        color: "#c5d5e9",
                        fontWeight: 700,
                      }}
                    >
                      {item.valorPrincipal === 1
                        ? abaMeta.unidadeSingular
                        : abaMeta.unidadePlural}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Rodapé */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "2px solid rgba(255,255,255,0.12)",
            paddingTop: "22px",
            fontSize: "22px",
            color: "#9fb3d1",
          }}
        >
          <span>Organizado no Peneira FC</span>
          <span style={{ color: "#38c6ff", fontWeight: 700 }}>
            futebol-app-kappa.vercel.app
          </span>
        </div>
      </div>
    ),
    {
      width: 1080,
      height: 1350,
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
