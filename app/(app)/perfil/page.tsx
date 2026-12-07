import { Suspense } from "react";
import { getDb } from "@/src/server/db";
import { obterSessao } from "@/src/server/auth/sessao";
import { obterEstatisticasTemporadaUsuario } from "@/src/server/temporada";
import { extrairDataJogoLocal } from "@/src/domain/estatisticas";
import { formatarTelefone } from "@/src/lib/telefone";
import { AppLoader } from "@/src/components/AppLoader";
import { CartaJogadorCard } from "@/src/components/CartaJogadorCard";
import { PageContainer } from "@/src/components/PageContainer";
import { PerfilRankingConfigClient } from "@/src/components/PerfilRankingConfigClient";
import { TrocarSenhaForm } from "@/src/components/TrocarSenhaForm";
import { PosicaoPerfilClient } from "@/src/components/PosicaoPerfilClient";
import { TermoPerfilCard } from "@/src/components/TermoPerfilCard";
import { VoltarMaisRodape, VoltarMaisTopo } from "@/src/components/VoltarMais";

function rotuloPagamentoHistorico(
  status: string,
  forma: string,
): { texto: string; classe: string } {
  if (status === "pago") {
    return {
      texto: "Pago (Pix)",
      classe:
        "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-[#6ee7b7]",
    };
  }
  if (status === "local") {
    return {
      texto: `No local (${forma === "cartao" ? "cartão" : "dinheiro"})`,
      classe:
        "bg-[#e8f4ff] text-[#0066e6] dark:bg-[#0066e6]/20 dark:text-[#38c6ff]",
    };
  }
  if (status === "contestado") {
    return {
      texto: "Contestado",
      classe: "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-[#fecaca]",
    };
  }
  return {
    texto: "Pendente",
    classe:
      "bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-[#fde68a]",
  };
}

function rotuloPresencaHistorico(presenca: string | null): string {
  if (presenca === "presente") return "Presente";
  if (presenca === "falta") return "Falta";
  return "Sem registro";
}

async function PerfilConteudo() {
  const sessao = await obterSessao();
  if (!sessao) return null;

  const { usuario } = sessao;
  const db = getDb();

  const [usuarioRes, membrosRes, statsTemporada] = await Promise.all([
    db
      .from("usuarios")
      .select("aceitou_termo_em")
      .eq("id", usuario.id)
      .maybeSingle(),
    db
      .from("membros")
      .select(
        "id, grupo_id, apelido, posicao, mostrar_no_ranking, numero_camisa, grupos!inner(nome, fuso)",
      )
      .eq("usuario_id", usuario.id)
      .eq("status", "ativo"),
    obterEstatisticasTemporadaUsuario(usuario.id, usuario.nome),
  ]);

  let membrosRaw = membrosRes.data as Array<Record<string, unknown>> | null;
  if (membrosRes.error) {
    const fallbackMembros = await db
      .from("membros")
      .select("id, grupo_id, apelido, posicao, grupos!inner(nome, fuso)")
      .eq("usuario_id", usuario.id)
      .eq("status", "ativo");
    membrosRaw = (fallbackMembros.data ?? []).map((m) => ({
      ...m,
      mostrar_no_ranking: true,
      numero_camisa: null,
    }));
  }

  const membroIds = (membrosRaw ?? []).map((m) => m.id as string);

  const [creditosRes, historicoInscRes] =
    membroIds.length > 0
      ? await Promise.all([
          db
            .from("creditos_membros")
            .select(
              "id, grupo_id, valor, status, motivo, criado_em, utilizado_em, grupos!inner(nome)",
            )
            .in("membro_id", membroIds)
            .in("status", ["disponivel", "utilizado"])
            .order("criado_em", { ascending: false })
            .limit(20),
          db
            .from("inscricoes")
            .select(
              "id, tipo, situacao, forma_pagamento, status_pagamento, presenca, jogos!inner(id, data_hora, status, grupos!inner(nome, fuso))",
            )
            .in("membro_id", membroIds)
            .eq("situacao", "ativa")
            .order("criado_em", { ascending: false })
            .limit(8),
        ])
      : [{ data: [] }, { data: [] }];

  const creditosRows = creditosRes.data ?? [];
  const creditosDisponiveis = creditosRows
    .filter((c) => c.status === "disponivel")
    .map((c) => {
      const g = Array.isArray(c.grupos) ? c.grupos[0] : c.grupos;
      return {
        id: c.id as string,
        grupoNome: (g?.nome as string) ?? "Grupo",
        valor: Number(c.valor),
        motivo: c.motivo as string,
        criado_em: c.criado_em as string,
      };
    });

  const creditosUtilizados = creditosRows
    .filter((c) => c.status === "utilizado")
    .slice(0, 5)
    .map((c) => {
      const g = Array.isArray(c.grupos) ? c.grupos[0] : c.grupos;
      return {
        id: c.id as string,
        grupoNome: (g?.nome as string) ?? "Grupo",
        valor: Number(c.valor),
        motivo: c.motivo as string,
        utilizado_em: (c.utilizado_em as string | null) ?? null,
      };
    });

  const totalCreditoDisponivel = creditosDisponiveis.reduce(
    (acc, c) => acc + c.valor,
    0,
  );

  const meuHistorico = (historicoInscRes.data ?? []).map((item) => {
    const jogo = Array.isArray(item.jogos) ? item.jogos[0] : item.jogos;
    const grupo = Array.isArray(jogo?.grupos) ? jogo.grupos[0] : jogo?.grupos;
    const fuso = (grupo?.fuso as string | null) || "America/Sao_Paulo";
    const dataIso = jogo?.data_hora
      ? extrairDataJogoLocal(jogo.data_hora as string, fuso)
      : "";
    const partes = dataIso.split("-");
    const dataCurta =
      partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : dataIso;

    return {
      id: item.id as string,
      grupoNome: (grupo?.nome as string) ?? "Grupo",
      dataCurta,
      tipo: item.tipo as string,
      presenca: (item.presenca as string | null) ?? null,
      statusPagamento: item.status_pagamento as string,
      formaPagamento: item.forma_pagamento as string,
    };
  });

  const aceitouTermoEm =
    (usuarioRes.data?.aceitou_termo_em as string | null) ?? null;

  const vinculos = (membrosRaw ?? []).map((m) => {
    const g = Array.isArray(m.grupos) ? m.grupos[0] : m.grupos;
    return {
      grupoId: m.grupo_id as string,
      grupoNome: (g?.nome as string) ?? "Grupo",
      apelido: m.apelido as string,
      posicao: (m.posicao === "goleiro" ? "goleiro" : "linha") as
        | "linha"
        | "goleiro",
      mostrarNoRanking:
        typeof m.mostrar_no_ranking === "boolean" ? m.mostrar_no_ranking : true,
      numeroCamisa:
        typeof m.numero_camisa === "number" ? m.numero_camisa : null,
    };
  });

  const faltaCompletarPerfil = vinculos.some((v) => v.numeroCamisa === null);
  const inicial = (usuario.nome.trim()[0] || "J").toUpperCase();

  return (
    <PageContainer variante="padrao" className="space-y-5">
      <VoltarMaisTopo />
      <div className="grid grid-cols-1 gap-5 min-[1440px]:grid-cols-12 min-[1440px]:items-start">
        <div className="space-y-5 min-[1440px]:col-span-5">
          {/* Hero do Perfil */}
          <section className="rounded-2xl bg-gradient-to-br from-[#021849] via-[#06204f] to-[#0a2a6b] p-5 text-white shadow-xs">
            <div className="flex items-center gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#0066e6] text-xl font-extrabold text-white ring-2 ring-[#38c6ff]/40">
                {inicial}
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#38c6ff]">
                  Meu perfil
                </p>
                <h1 className="break-words text-xl font-extrabold tracking-tight text-white sm:text-2xl">
                  {usuario.nome}
                </h1>
                <p className="font-mono text-xs text-[#c5d5e9]">
                  {formatarTelefone(usuario.telefone)}
                  {usuario.email ? ` · ${usuario.email}` : ""}
                </p>
              </div>
            </div>
          </section>

          {/* Complete seu perfil (exibido apenas enquanto faltar número da camisa) */}
          {faltaCompletarPerfil && (
            <section className="rounded-2xl border border-[#0066e6]/30 bg-[#e8f4ff]/60 p-4 dark:border-[#38c6ff]/30 dark:bg-[#0066e6]/15">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#0066e6] dark:text-[#38c6ff]">
                Complete seu perfil
              </p>
              <p className="mt-1 text-xs text-[#1a1a2e] dark:text-[#f1f5f9]">
                Escolha o número da sua camisa (1 a 99) na seção{" "}
                <span className="font-bold">Ranking e camisa</span> para exibir
                na sua Carta do Jogador.
              </p>
            </section>
          )}

          {/* Carta do Jogador com estatísticas reais da temporada */}
          <CartaJogadorCard nomeUsuario={usuario.nome} stats={statsTemporada} />

          {/* Créditos de partidas canceladas (ex.: chuva) */}
          <section
            className={`rounded-2xl border p-5 ${
              totalCreditoDisponivel > 0
                ? "border-emerald-300 bg-emerald-50/70 dark:border-emerald-500/30 dark:bg-emerald-500/10"
                : "border-[#e2e8f0] bg-white dark:border-[#1e3a6e] dark:bg-[#0d1e3d]"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#5a6270] dark:text-[#9fb3d1]">
                  Crédito de partida
                </p>
                <p
                  className={`mt-1 font-mono text-2xl font-extrabold ${
                    totalCreditoDisponivel > 0
                      ? "text-emerald-700 dark:text-[#6ee7b7]"
                      : "text-[#1a1a2e] dark:text-[#f1f5f9]"
                  }`}
                >
                  R$ {totalCreditoDisponivel.toFixed(2).replace(".", ",")}
                </p>
              </div>
              {totalCreditoDisponivel > 0 && (
                <span className="rounded-full bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white">
                  {creditosDisponiveis.length} disponível(is)
                </span>
              )}
            </div>

            {creditosDisponiveis.length > 0 ? (
              <div className="mt-3 space-y-2">
                <p className="text-xs font-medium text-emerald-800 dark:text-[#6ee7b7]">
                  Será abatido automaticamente na próxima partida em que você
                  entrar na lista.
                </p>
                <ul className="space-y-1.5">
                  {creditosDisponiveis.map((c) => (
                    <li
                      key={c.id}
                      className="flex items-center justify-between rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs dark:border-emerald-500/30 dark:bg-[#071633]"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
                          {c.grupoNome}
                        </p>
                        <p className="text-[#5a6270] dark:text-[#9fb3d1]">
                          {c.motivo}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono font-extrabold text-emerald-700 dark:text-[#6ee7b7]">
                        R$ {c.valor.toFixed(2).replace(".", ",")}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="mt-2 text-xs text-[#5a6270] dark:text-[#9fb3d1]">
                Nenhum crédito pendente. Quando uma partida paga for cancelada
                (chuva, falta de jogadores, feriado, etc.), seu crédito
                aparecerá aqui.
              </p>
            )}

            {creditosUtilizados.length > 0 && (
              <div className="mt-4 border-t border-[#e2e8f0] pt-3 dark:border-[#1e3a6e]">
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#5a6270] dark:text-[#9fb3d1]">
                  Últimos créditos utilizados
                </p>
                <ul className="space-y-1">
                  {creditosUtilizados.map((c) => (
                    <li
                      key={c.id}
                      className="flex items-center justify-between text-xs text-[#5a6270] dark:text-[#9fb3d1]"
                    >
                      <span>
                        {c.grupoNome} · {c.motivo}
                      </span>
                      <span className="shrink-0 font-mono font-semibold">
                        R$ {c.valor.toFixed(2).replace(".", ",")}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Meu histórico (só meu): presença e pagamento das últimas rodadas */}
          <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5 dark:border-[#1e3a6e] dark:bg-[#0d1e3d]">
            <h2 className="text-base font-bold tracking-tight text-[#1a1a2e] dark:text-[#f1f5f9]">
              Meu histórico
            </h2>
            <p className="mt-0.5 text-xs text-[#5a6270] dark:text-[#9fb3d1]">
              Presença e pagamento das suas últimas inscrições (visível só para
              você).
            </p>
            {meuHistorico.length === 0 ? (
              <p className="mt-3 text-xs text-[#5a6270] dark:text-[#9fb3d1]">
                Nenhuma inscrição recente registrada.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[#e2e8f0] dark:divide-[#1e3a6e]">
                {meuHistorico.map((h) => {
                  const pag = rotuloPagamentoHistorico(
                    h.statusPagamento,
                    h.formaPagamento,
                  );
                  return (
                    <li
                      key={h.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-mono font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
                          {h.dataCurta} · {h.grupoNome}
                        </p>
                        <p className="text-[#5a6270] dark:text-[#9fb3d1]">
                          {h.tipo === "titular" ? "Titular" : "Suplente"} ·{" "}
                          {rotuloPresencaHistorico(h.presenca)}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${pag.classe}`}
                      >
                        {pag.texto}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <div className="space-y-5 min-[1440px]:col-span-7">
          <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5 dark:border-[#1e3a6e] dark:bg-[#0d1e3d]">
            <h2 className="mb-1 text-base font-bold tracking-tight text-[#1a1a2e] dark:text-[#f1f5f9]">
              Apelido e posição
            </h2>
            <p className="mb-4 text-xs text-[#5a6270] dark:text-[#9fb3d1]">
              Altere seu apelido quando quiser ou alterne entre Linha e Goleiro
              antes de se inscrever no jogo.
            </p>
            <PosicaoPerfilClient vinculosIniciais={vinculos} />
          </section>

          <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5 dark:border-[#1e3a6e] dark:bg-[#0d1e3d]">
            <h2 className="mb-1 text-base font-bold tracking-tight text-[#1a1a2e] dark:text-[#f1f5f9]">
              Ranking e camisa
            </h2>
            <p className="mb-4 text-xs text-[#5a6270] dark:text-[#9fb3d1]">
              Defina o número da sua camisa e se deseja aparecer no ranking
              público do grupo.
            </p>
            <PerfilRankingConfigClient vinculosIniciais={vinculos} />
          </section>

          <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5 dark:border-[#1e3a6e] dark:bg-[#0d1e3d]">
            <h2 className="mb-4 text-base font-bold tracking-tight text-[#1a1a2e] dark:text-[#f1f5f9]">
              Trocar senha
            </h2>
            <TrocarSenhaForm />
          </section>

          <TermoPerfilCard
            aceitouEmInicial={aceitouTermoEm}
            isSuperadmin={usuario.is_superadmin}
          />
        </div>
      </div>
      <VoltarMaisRodape />
    </PageContainer>
  );
}

export default function PerfilPage() {
  return (
    <Suspense fallback={<AppLoader mensagem="Carregando perfil..." />}>
      <PerfilConteudo />
    </Suspense>
  );
}
