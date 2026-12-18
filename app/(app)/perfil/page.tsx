import { Suspense } from "react";
import { getDb } from "@/src/server/db";
import { obterSessao } from "@/src/server/auth/sessao";
import {
  obterEstatisticasTemporadaPorGrupo,
  obterEstatisticasTemporadaUsuario,
} from "@/src/server/temporada";
import { extrairDataJogoLocal } from "@/src/domain/estatisticas";
import { formatarTelefone } from "@/src/lib/telefone";
import { AppLoader } from "@/src/components/AppLoader";
import { PageContainer } from "@/src/components/PageContainer";
import { PerfilGrupoDadosClient } from "@/src/components/PerfilGrupoDadosClient";
import { PerfilRankingConfigClient } from "@/src/components/PerfilRankingConfigClient";
import { TrocarSenhaForm } from "@/src/components/TrocarSenhaForm";
import { PosicaoPerfilClient } from "@/src/components/PosicaoPerfilClient";
import { TermoPerfilCard } from "@/src/components/TermoPerfilCard";
import { VoltarMaisRodape, VoltarMaisTopo } from "@/src/components/VoltarMais";

async function PerfilConteudo() {
  const sessao = await obterSessao();
  if (!sessao) return null;

  const { usuario } = sessao;
  const db = getDb();

  const [usuarioComVersaoRes, membrosRes] = await Promise.all([
    db
      .from("usuarios")
      .select("aceitou_termo_em, termo_versao")
      .eq("id", usuario.id)
      .maybeSingle(),
    db
      .from("membros")
      .select(
        "id, grupo_id, apelido, posicao, mostrar_no_ranking, numero_camisa, grupos!inner(nome, fuso)",
      )
      .eq("usuario_id", usuario.id)
      .eq("status", "ativo"),
  ]);

  let aceitouTermoEm: string | null =
    (usuarioComVersaoRes.data?.aceitou_termo_em as string | null) ?? null;
  let termoVersao: string | null =
    (usuarioComVersaoRes.data?.termo_versao as string | null) ?? null;

  if (usuarioComVersaoRes.error) {
    const fallbackUsuario = await db
      .from("usuarios")
      .select("aceitou_termo_em")
      .eq("id", usuario.id)
      .maybeSingle();
    aceitouTermoEm =
      (fallbackUsuario.data?.aceitou_termo_em as string | null) ?? null;
    termoVersao = null;
  }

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
  const grupoIds = (membrosRaw ?? []).map((m) => m.grupo_id as string);

  const [creditosRes, historicoInscRes, statsPorGrupo, statsFallback] =
    await Promise.all([
      membroIds.length > 0
        ? db
            .from("creditos_membros")
            .select(
              "id, grupo_id, valor, status, motivo, criado_em, utilizado_em, grupos!inner(nome)",
            )
            .in("membro_id", membroIds)
            .in("status", ["disponivel", "utilizado"])
            .order("criado_em", { ascending: false })
            .limit(40)
        : Promise.resolve({ data: [] }),
      membroIds.length > 0
        ? db
            .from("inscricoes")
            .select(
              "id, tipo, situacao, forma_pagamento, status_pagamento, presenca, jogos!inner(id, grupo_id, data_hora, status, grupos!inner(nome, fuso))",
            )
            .in("membro_id", membroIds)
            .eq("situacao", "ativa")
            .order("criado_em", { ascending: false })
            .limit(32)
        : Promise.resolve({ data: [] }),
      obterEstatisticasTemporadaPorGrupo(usuario.id, usuario.nome, grupoIds),
      grupoIds.length === 0
        ? obterEstatisticasTemporadaUsuario(usuario.id, usuario.nome)
        : Promise.resolve(null),
    ]);

  const creditosRows = creditosRes.data ?? [];
  const creditosDisponiveis = creditosRows
    .filter((c) => c.status === "disponivel")
    .map((c) => {
      const g = Array.isArray(c.grupos) ? c.grupos[0] : c.grupos;
      return {
        id: c.id as string,
        grupoId: c.grupo_id as string,
        grupoNome: (g?.nome as string) ?? "Grupo",
        valor: Number(c.valor),
        motivo: c.motivo as string,
        criado_em: c.criado_em as string,
      };
    });

  const creditosUtilizados = creditosRows
    .filter((c) => c.status === "utilizado")
    .map((c) => {
      const g = Array.isArray(c.grupos) ? c.grupos[0] : c.grupos;
      return {
        id: c.id as string,
        grupoId: c.grupo_id as string,
        grupoNome: (g?.nome as string) ?? "Grupo",
        valor: Number(c.valor),
        motivo: c.motivo as string,
        utilizado_em: (c.utilizado_em as string | null) ?? null,
      };
    });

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
      grupoId: (jogo?.grupo_id as string) ?? "",
      grupoNome: (grupo?.nome as string) ?? "Grupo",
      dataCurta,
      tipo: item.tipo as string,
      presenca: (item.presenca as string | null) ?? null,
      statusPagamento: item.status_pagamento as string,
      formaPagamento: item.forma_pagamento as string,
    };
  });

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
          <section className="rounded-2xl border border-[#d5dbe6] bg-gradient-to-br from-white via-[#f8fbff] to-[#eaf2ff] p-5 text-[#0f172a] shadow-xs dark:border-[#1e3a6e] dark:from-[#021849] dark:via-[#06204f] dark:to-[#0a2a6b] dark:text-white">
            <div className="flex items-center gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#0066e6] text-xl font-extrabold text-white ring-2 ring-[#bfdbfe] dark:ring-[#38c6ff]/40">
                {inicial}
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#0066e6] dark:text-[#38c6ff]">
                  Meu perfil
                </p>
                <h1 className="break-words text-xl font-extrabold tracking-tight text-[#0f172a] dark:text-white sm:text-2xl">
                  {usuario.nome}
                </h1>
                <p className="font-mono text-xs text-[#475569] dark:text-[#c5d5e9]">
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

          {/* Carta do Jogador, Créditos e Meu histórico filtrados pelo grupo ativo */}
          <PerfilGrupoDadosClient
            nomeUsuario={usuario.nome}
            grupos={vinculos.map((v) => ({ id: v.grupoId, nome: v.grupoNome }))}
            statsPorGrupo={statsPorGrupo}
            statsFallback={
              statsFallback ??
              statsPorGrupo[vinculos[0]?.grupoId ?? ""] ?? {
                ano: new Date().getFullYear(),
                apelido: usuario.nome.trim().split(/\s+/)[0] || usuario.nome,
                posicao: "linha",
                grupoId: null,
                grupoNome: null,
                rodadas: 0,
                partidas: 0,
                vitorias: 0,
                empates: 0,
                derrotas: 0,
                gols: 0,
                assistencias: 0,
                aproveitamento: 0,
                participacoesGol: 0,
              }
            }
            creditosDisponiveis={creditosDisponiveis}
            creditosUtilizados={creditosUtilizados}
            meuHistorico={meuHistorico}
          />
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
            termoVersaoInicial={termoVersao}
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
