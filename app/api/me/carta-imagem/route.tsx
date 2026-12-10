import { ImageResponse } from "next/og";
import { connection } from "next/server";
import { exigirSessao, jsonErro } from "@/src/server/guards";
import { obterEstatisticasTemporadaUsuario } from "@/src/server/temporada";

export async function GET(request: Request) {
  await connection();

  const auth = await exigirSessao();
  if (!auth.ok) return auth.resposta;

  const url = new URL(request.url);
  const grupoIdParam = url.searchParams.get("grupoId")?.trim() || undefined;

  const usuario = auth.dados;
  const stats = await obterEstatisticasTemporadaUsuario(
    usuario.id,
    usuario.nome,
    grupoIdParam,
  );

  if (!stats) {
    return jsonErro("Estatísticas indisponíveis.", 404);
  }

  const nomeExibicao = stats.apelido || usuario.nome;
  const inicial = (nomeExibicao.trim()[0] || "J").toUpperCase();
  const siglaPosicao = stats.posicao === "goleiro" ? "GOL" : "LIN";
  const rotuloPosicao = stats.posicao === "goleiro" ? "Goleiro" : "Linha";

  const cards = [
    {
      label: "RODADAS",
      valor: String(stats.rodadas),
      pos: stats.posicoes?.rodadas ? `${stats.posicoes.rodadas}º` : null,
      destaque: false,
    },
    {
      label: "GOLS",
      valor: String(stats.gols),
      pos: stats.posicoes?.gols ? `${stats.posicoes.gols}º` : null,
      destaque: true,
    },
    {
      label: "ASSIST.",
      valor: String(stats.assistencias),
      pos: stats.posicoes?.assistencias
        ? `${stats.posicoes.assistencias}º`
        : null,
      destaque: false,
    },
    {
      label: "VITÓRIAS",
      valor: String(stats.vitorias),
      pos: stats.posicoes?.vitorias ? `${stats.posicoes.vitorias}º` : null,
      destaque: false,
    },
    {
      label: "PARTIDAS",
      valor: String(stats.partidas),
      pos: null,
      destaque: false,
    },
    {
      label: "G + A",
      valor: String(stats.participacoesGol),
      pos: null,
      destaque: true,
    },
  ];

  const ultimas = (stats.formaRecente ?? []).slice(0, 4);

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
        {/* Topo */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span
              style={{
                fontSize: "24px",
                fontWeight: 800,
                letterSpacing: "4px",
                color: "#38c6ff",
              }}
            >
              PENEIRA FC · CARTA DO JOGADOR
            </span>
            <span
              style={{
                fontSize: "26px",
                fontWeight: 600,
                color: "#c5d5e9",
                marginTop: "6px",
              }}
            >
              Temporada {stats.ano}
            </span>
          </div>

          <div style={{ display: "flex", gap: "14px", alignItems: "center" }}>
            {stats.numeroCamisa !== null && stats.numeroCamisa !== undefined && (
              <div
                style={{
                  display: "flex",
                  padding: "10px 22px",
                  borderRadius: "16px",
                  border: "2px solid rgba(255,255,255,0.25)",
                  backgroundColor: "rgba(255,255,255,0.1)",
                  fontSize: "28px",
                  fontWeight: 800,
                }}
              >
                #{stats.numeroCamisa}
              </div>
            )}
            <div
              style={{
                display: "flex",
                padding: "10px 24px",
                borderRadius: "16px",
                border: "2px solid rgba(56,198,255,0.45)",
                backgroundColor: "rgba(0,102,230,0.35)",
                color: "#38c6ff",
                fontSize: "28px",
                fontWeight: 800,
              }}
            >
              {siglaPosicao}
            </div>
          </div>
        </div>

        {/* Identificação + Aproveitamento */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "28px",
            marginTop: "24px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "28px" }}>
            <div
              style={{
                width: "128px",
                height: "128px",
                borderRadius: "32px",
                background: "linear-gradient(135deg, #0066e6 0%, #38c6ff 100%)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "58px",
                fontWeight: 900,
                border: "3px solid rgba(255,255,255,0.28)",
              }}
            >
              {inicial}
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span
                style={{
                  fontSize: "48px",
                  fontWeight: 900,
                  lineHeight: 1.1,
                }}
              >
                {nomeExibicao}
              </span>
              <span
                style={{
                  fontSize: "26px",
                  color: "#c5d5e9",
                  marginTop: "10px",
                }}
              >
                {rotuloPosicao}
                {stats.grupoNome ? ` · ${stats.grupoNome}` : ""}
              </span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              padding: "20px 30px",
              borderRadius: "28px",
              border: "2px solid rgba(255,255,255,0.18)",
              backgroundColor: "rgba(255,255,255,0.1)",
            }}
          >
            <span
              style={{
                fontSize: "44px",
                fontWeight: 900,
                color: "#38c6ff",
              }}
            >
              {stats.aproveitamento}%
            </span>
            <span
              style={{
                fontSize: "18px",
                fontWeight: 700,
                letterSpacing: "2px",
                color: "#c5d5e9",
                marginTop: "4px",
              }}
            >
              APROV.
            </span>
          </div>
        </div>

        {/* Grade 3x2 */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "20px",
            marginTop: "28px",
          }}
        >
          {cards.map((c) => (
            <div
              key={c.label}
              style={{
                width: "300px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                padding: "28px 16px",
                borderRadius: "28px",
                border: "2px solid rgba(255,255,255,0.12)",
                backgroundColor: "rgba(255,255,255,0.08)",
              }}
            >
              <span
                style={{
                  fontSize: "52px",
                  fontWeight: 900,
                  color: c.destaque ? "#38c6ff" : "#ffffff",
                }}
              >
                {c.valor}
              </span>
              <span
                style={{
                  fontSize: "20px",
                  fontWeight: 700,
                  letterSpacing: "2px",
                  color: "#9fb3d1",
                  marginTop: "6px",
                }}
              >
                {c.label}
              </span>
              {c.pos && (
                <span
                  style={{
                    fontSize: "20px",
                    fontWeight: 800,
                    color: "#38c6ff",
                    marginTop: "6px",
                  }}
                >
                  {c.pos} no grupo
                </span>
              )}
            </div>
          ))}
        </div>

        {/* Forma recente */}
        {ultimas.length > 0 && (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "12px",
              padding: "24px 28px",
              borderRadius: "24px",
              border: "2px solid rgba(255,255,255,0.12)",
              backgroundColor: "rgba(255,255,255,0.06)",
            }}
          >
            <span
              style={{
                fontSize: "18px",
                fontWeight: 800,
                letterSpacing: "2px",
                color: "#9fb3d1",
              }}
            >
              FORMA RECENTE
            </span>
            {ultimas.map((r) => {
              const p = r.dataJogo.split("-");
              const dataCurta =
                p.length === 3 ? `${p[2]}/${p[1]}` : r.dataJogo;
              return (
                <div
                  key={r.dataJogo}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: "24px",
                    color: "#c5d5e9",
                  }}
                >
                  <span style={{ fontWeight: 800, color: "#ffffff" }}>
                    {dataCurta}
                  </span>
                  <span>
                    {r.vitorias}V · {r.empates}E · {r.derrotas}D
                  </span>
                  <span style={{ fontWeight: 800, color: "#38c6ff" }}>
                    {r.papel === "goleiro"
                      ? `${r.golsSofridos} GS`
                      : `${r.gols}G · ${r.assistencias}A`}
                  </span>
                </div>
              );
            })}
          </div>
        )}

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
