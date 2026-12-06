import { Suspense } from "react";
import { getDb } from "@/src/server/db";
import { obterSessao } from "@/src/server/auth/sessao";
import { obterEstatisticasTemporadaUsuario } from "@/src/server/temporada";
import { formatarTelefone } from "@/src/lib/telefone";
import { AppLoader } from "@/src/components/AppLoader";
import { CartaJogadorCard } from "@/src/components/CartaJogadorCard";
import { PageContainer } from "@/src/components/PageContainer";
import { TrocarSenhaForm } from "@/src/components/TrocarSenhaForm";
import { PosicaoPerfilClient } from "@/src/components/PosicaoPerfilClient";
import { FeedbackCard } from "@/src/components/FeedbackCard";
import { TermoPerfilCard } from "@/src/components/TermoPerfilCard";
import { VoltarMaisRodape, VoltarMaisTopo } from "@/src/components/VoltarMais";

async function PerfilConteudo() {
  const sessao = await obterSessao();
  if (!sessao) return null;

  const { usuario } = sessao;

  const [{ data: usuarioDados }, { data: membros }, statsTemporada] =
    await Promise.all([
      getDb()
        .from("usuarios")
        .select("aceitou_termo_em")
        .eq("id", usuario.id)
        .maybeSingle(),
      getDb()
        .from("membros")
        .select("id, grupo_id, apelido, posicao, grupos!inner(nome)")
        .eq("usuario_id", usuario.id)
        .eq("status", "ativo"),
      obterEstatisticasTemporadaUsuario(usuario.id, usuario.nome),
    ]);

  const membroIds = (membros ?? []).map((m) => m.id);
  const { data: creditosRows } =
    membroIds.length > 0
      ? await getDb()
          .from("creditos_membros")
          .select(
            "id, grupo_id, valor, status, motivo, criado_em, utilizado_em, grupos!inner(nome)",
          )
          .in("membro_id", membroIds)
          .in("status", ["disponivel", "utilizado"])
          .order("criado_em", { ascending: false })
          .limit(20)
      : { data: [] };

  const creditosDisponiveis = (creditosRows ?? [])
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

  const creditosUtilizados = (creditosRows ?? [])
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

  const aceitouTermoEm =
    (usuarioDados?.aceitou_termo_em as string | null) ?? null;

  const vinculos = (membros ?? []).map((m) => {
    const g = Array.isArray(m.grupos) ? m.grupos[0] : m.grupos;
    return {
      grupoId: m.grupo_id,
      grupoNome: g.nome,
      apelido: m.apelido,
      posicao: m.posicao as "linha" | "goleiro",
    };
  });

  const inicial = (usuario.nome.trim()[0] || "J").toUpperCase();

  return (
    <PageContainer variante="padrao" className="space-y-5">
      <VoltarMaisTopo />
      <div className="grid grid-cols-1 gap-5 min-[1440px]:grid-cols-12 min-[1440px]:items-start">
        <div className="space-y-5 min-[1440px]:col-span-5">
          {/* Hero do Perfil */}
          <section className="rounded-2xl bg-gradient-to-br from-[#021849] via-[#06204f] to-[#0a2a6b] p-5 text-white shadow-sm">
            <div className="flex items-center gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#0066e6] text-xl font-extrabold text-white ring-2 ring-[#38c6ff]/40">
                {inicial}
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#38c6ff]">
                  Meu perfil
                </p>
                <h1 className="truncate text-xl font-extrabold tracking-tight text-white sm:text-2xl">
                  {usuario.nome}
                </h1>
                <p className="text-xs text-[#c5d5e9]">
                  {formatarTelefone(usuario.telefone)}
                  {usuario.email ? ` · ${usuario.email}` : ""}
                </p>
              </div>
            </div>
          </section>

          {/* Carta do Jogador com estatísticas reais da temporada */}
          <CartaJogadorCard nomeUsuario={usuario.nome} stats={statsTemporada} />

          {/* Créditos de partidas canceladas (ex.: chuva) */}
          <section
            className={`rounded-2xl border p-5 ${
              totalCreditoDisponivel > 0
                ? "border-emerald-300 bg-emerald-50/70"
                : "border-[#e2e8f0] bg-white"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#5a6270]">
                  Crédito de partida
                </p>
                <p
                  className={`mt-1 text-2xl font-extrabold ${
                    totalCreditoDisponivel > 0
                      ? "text-emerald-700"
                      : "text-[#1a1a2e]"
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
                <p className="text-xs font-medium text-emerald-800">
                  Será abatido automaticamente na próxima partida em que você
                  entrar na lista.
                </p>
                <ul className="space-y-1.5">
                  {creditosDisponiveis.map((c) => (
                    <li
                      key={c.id}
                      className="flex items-center justify-between rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-[#1a1a2e]">
                          {c.grupoNome}
                        </p>
                        <p className="truncate text-[#5a6270]">{c.motivo}</p>
                      </div>
                      <span className="shrink-0 font-extrabold text-emerald-700">
                        R$ {c.valor.toFixed(2).replace(".", ",")}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="mt-2 text-xs text-[#5a6270]">
                Nenhum crédito pendente. Quando uma partida paga for cancelada
                (chuva, falta de jogadores, feriado, etc.), seu crédito
                aparecerá aqui.
              </p>
            )}

            {creditosUtilizados.length > 0 && (
              <div className="mt-4 border-t border-[#e2e8f0] pt-3">
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#5a6270]">
                  Últimos créditos utilizados
                </p>
                <ul className="space-y-1">
                  {creditosUtilizados.map((c) => (
                    <li
                      key={c.id}
                      className="flex items-center justify-between text-xs text-[#5a6270]"
                    >
                      <span className="truncate">
                        {c.grupoNome} · {c.motivo}
                      </span>
                      <span className="shrink-0 font-semibold">
                        R$ {c.valor.toFixed(2).replace(".", ",")}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>

        <div className="space-y-5 min-[1440px]:col-span-7">
          <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5">
            <h2 className="mb-1 text-base font-bold tracking-tight text-[#1a1a2e]">
              Apelido e posição
            </h2>
            <p className="mb-4 text-xs text-[#5a6270]">
              Altere seu apelido quando quiser ou alterne entre Linha e Goleiro antes de se inscrever no jogo.
            </p>
            <PosicaoPerfilClient vinculosIniciais={vinculos} />
          </section>

          <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5">
            <h2 className="mb-4 text-base font-bold tracking-tight text-[#1a1a2e]">
              Trocar senha
            </h2>
            <TrocarSenhaForm />
          </section>

          <TermoPerfilCard aceitouEmInicial={aceitouTermoEm} />

          <FeedbackCard />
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
