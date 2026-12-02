import { Suspense } from "react";
import Link from "next/link";
import { formatarMesReferencia } from "@/src/domain/caixa";
import {
  extrairConfigGrupo,
  formatarDiaSemana,
  type GrupoConfigDados,
} from "@/src/schemas/grupos";
import {
  obterSaldoPublicoGrupo,
  type SaldoPublicoGrupo,
} from "@/src/server/caixa";
import { getDb } from "@/src/server/db";
import { obterSessao } from "@/src/server/auth/sessao";
import { MuralAvisosClient } from "@/src/components/MuralAvisosClient";
import { NotificacoesPushCard } from "@/src/components/NotificacoesPushCard";

function formatarReal(v: number): string {
  const sinal = v < 0 ? "-" : "";
  return `${sinal}R$ ${Math.abs(v).toFixed(2).replace(".", ",")}`;
}

async function InicioConteudo() {
  const sessao = await obterSessao();
  if (!sessao) return null;

  const db = getDb();
  const usuario = sessao.usuario;

  const gruposBase: {
    id: string;
    nome: string;
    fuso: string;
    papel: string;
    config: GrupoConfigDados;
  }[] = usuario.is_superadmin
    ? ((
        await db
          .from("grupos")
          .select("id, nome, fuso, config")
          .order("criado_em", { ascending: false })
      ).data ?? []).map((g) => ({
        id: g.id,
        nome: g.nome,
        fuso: g.fuso || "America/Sao_Paulo",
        papel: "Superadmin",
        config: extrairConfigGrupo(g.config),
      }))
    : ((
        await db
          .from("membros")
          .select(
            "apelido, posicao, papel_adm, papel_fiscal, grupos!inner(id, nome, fuso, config)",
          )
          .eq("usuario_id", usuario.id)
          .eq("status", "ativo")
      ).data ?? []).map((m) => {
        const g = Array.isArray(m.grupos) ? m.grupos[0] : m.grupos;
        const papeis = [
          m.papel_adm ? "ADM" : null,
          !m.papel_adm && m.papel_fiscal ? "Fiscal" : null,
          "Jogador",
        ].filter(Boolean);
        return {
          id: g.id,
          nome: g.nome,
          fuso: g.fuso || "America/Sao_Paulo",
          papel: papeis.join(" · "),
          config: extrairConfigGrupo(g.config),
        };
      });

  const grupos: Array<
    (typeof gruposBase)[number] & { saldoCaixa: SaldoPublicoGrupo | null }
  > = await Promise.all(
    gruposBase.map(async (g) => ({
      ...g,
      saldoCaixa: await obterSaldoPublicoGrupo(g.id, g.fuso),
    })),
  );

  const primeiroNome = usuario.nome.trim().split(/\s+/)[0] || usuario.nome;
  const grupoPrincipal = grupos[0] ?? null;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Hero Card de boas-vindas */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#021849] via-[#06204f] to-[#0a2a6b] p-5 text-white shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#38c6ff]">
              {grupos.length === 1 ? grupos[0].nome : "Seu painel do racha"}
            </p>
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Olá, {primeiroNome}!
            </h1>
            <p className="max-w-md text-sm text-[#c5d5e9]">
              Acompanhe a lista da semana, confirme sua vaga e veja os times
              sorteados em um só lugar.
            </p>
          </div>
          {grupoPrincipal && (
            <span className="rounded-full border border-[#38c6ff]/30 bg-[#0066e6]/30 px-3 py-1 text-xs font-semibold text-[#38c6ff]">
              {grupoPrincipal.papel}
            </span>
          )}
        </div>

        {grupoPrincipal && (
          <div className="mt-5 grid grid-cols-1 gap-2.5 sm:flex sm:flex-wrap">
            <Link
              href={`/lista?grupoId=${grupoPrincipal.id}`}
              className="inline-flex items-center justify-center rounded-xl bg-[#0066e6] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#0052bd]"
            >
              Ver lista do jogo →
            </Link>
            <Link
              href={`/minha-inscricao?grupoId=${grupoPrincipal.id}`}
              className="inline-flex items-center justify-center rounded-xl border border-[#3c506f] bg-[#0a2a6b]/80 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0a2a6b]"
            >
              Minha inscrição
            </Link>
            <Link
              href={`/times?grupoId=${grupoPrincipal.id}`}
              className="inline-flex items-center justify-center rounded-xl border border-[#3c506f] bg-transparent px-4 py-2.5 text-sm font-semibold text-[#c5d5e9] transition hover:bg-[#0a2a6b]/60 hover:text-white"
            >
              Times sorteados
            </Link>
          </div>
        )}
      </section>

      {/* Notificações push bem acima para garantir que o jogador ative */}
      <NotificacoesPushCard />

      {/* Seus grupos */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-base font-bold tracking-tight text-[#1a1a2e]">
            Seus grupos ({grupos.length})
          </h2>
          {usuario.is_superadmin && (
            <Link
              href="/superadmin/grupos"
              className="text-xs font-semibold text-[#0066e6] hover:underline"
            >
              Gerenciar grupos →
            </Link>
          )}
        </div>

        {grupos.length === 0 ? (
          <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 text-center text-sm text-[#5a6270]">
            Nenhum grupo encontrado ainda.
            {usuario.is_superadmin && (
              <>
                {" "}
                <Link
                  href="/superadmin/grupos"
                  className="font-semibold text-[#0066e6] hover:underline"
                >
                  Criar primeiro grupo
                </Link>
              </>
            )}
          </div>
        ) : (
          <div className="grid gap-4">
            {grupos.map((g) => {
              const diaTexto = formatarDiaSemana(g.config.dia_jogo);
              const horarioTexto = [
                diaTexto,
                g.config.hora_jogo ? `às ${g.config.hora_jogo}` : null,
              ]
                .filter(Boolean)
                .join(" ");

              return (
                <article
                  key={g.id}
                  className="rounded-2xl border border-[#e2e8f0] bg-white p-5 transition hover:border-[#cbd5e1]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-bold tracking-tight text-[#1a1a2e]">
                          {g.nome}
                        </h3>
                        <span className="rounded-full bg-[#e8f4ff] px-2.5 py-0.5 text-[11px] font-semibold text-[#0066e6]">
                          {g.papel}
                        </span>
                      </div>
                    </div>

                    {g.saldoCaixa && (
                      <div className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3 py-1.5 text-right">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#5a6270]">
                          Caixa ·{" "}
                          {formatarMesReferencia(
                            g.saldoCaixa.ano,
                            g.saldoCaixa.mes,
                          )}
                        </p>
                        <p
                          className={`text-sm font-extrabold ${
                            g.saldoCaixa.saldoAtual >= 0
                              ? "text-[#0066e6]"
                              : "text-red-700"
                          }`}
                        >
                          {formatarReal(g.saldoCaixa.saldoAtual)}
                        </p>
                      </div>
                    )}
                  </div>

                  {(horarioTexto ||
                    g.config.chave_pix ||
                    g.config.local_nome ||
                    g.config.local_url) && (
                    <div className="mt-4 grid gap-2.5 rounded-xl bg-[#f4f7fc] p-3.5 text-xs text-[#5a6270] sm:grid-cols-2">
                      {horarioTexto && (
                        <div>
                          <p className="font-semibold uppercase tracking-wider text-[10px] text-[#5a6270]">
                            Horário do jogo
                          </p>
                          <p className="mt-0.5 text-sm font-semibold text-[#1a1a2e]">
                            {horarioTexto}
                          </p>
                        </div>
                      )}
                      {(g.config.local_nome || g.config.local_url) && (
                        <div>
                          <p className="font-semibold uppercase tracking-wider text-[10px] text-[#5a6270]">
                            Local
                          </p>
                          <p className="mt-0.5 text-sm font-semibold text-[#1a1a2e]">
                            {g.config.local_nome || "Localização cadastrada"}
                            {g.config.local_url && (
                              <>
                                {" "}
                                <a
                                  href={g.config.local_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center font-semibold text-[#0066e6] hover:underline"
                                >
                                  Mapa ↗
                                </a>
                              </>
                            )}
                          </p>
                        </div>
                      )}
                      {g.config.chave_pix && (
                        <div className="sm:col-span-2">
                          <p className="font-semibold uppercase tracking-wider text-[10px] text-[#5a6270]">
                            Chave Pix
                          </p>
                          <code className="mt-1 inline-block rounded-lg border border-[#e2e8f0] bg-white px-2.5 py-1 text-xs font-semibold text-[#1a1a2e]">
                            {g.config.chave_pix}
                          </code>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap gap-2">
                    <Link
                      href={`/lista?grupoId=${g.id}`}
                      className="rounded-xl bg-[#0066e6] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#0052bd]"
                    >
                      Lista
                    </Link>
                    <Link
                      href={`/minha-inscricao?grupoId=${g.id}`}
                      className="rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] px-4 py-2 text-xs font-bold text-[#0066e6] transition hover:bg-[#d6ebff]"
                    >
                      Inscrição
                    </Link>
                    <Link
                      href={`/times?grupoId=${g.id}`}
                      className="rounded-xl border border-[#e2e8f0] bg-white px-4 py-2 text-xs font-semibold text-[#1a1a2e] transition hover:bg-[#f4f7fc]"
                    >
                      Times
                    </Link>
                    {(usuario.is_superadmin || g.papel.includes("ADM")) && (
                      <Link
                        href={`/gestao/configuracoes?grupoId=${g.id}`}
                        className="rounded-xl border border-[#e2e8f0] bg-white px-3.5 py-2 text-xs font-semibold text-[#5a6270] transition hover:bg-[#f4f7fc] hover:text-[#1a1a2e]"
                      >
                        Configurações
                      </Link>
                    )}
                    {(usuario.is_superadmin ||
                      g.papel.includes("ADM") ||
                      g.papel.includes("Fiscal")) && (
                      <Link
                        href={`/gestao/pendentes?grupoId=${g.id}`}
                        className="rounded-xl border border-[#e2e8f0] bg-white px-3.5 py-2 text-xs font-semibold text-[#5a6270] transition hover:bg-[#f4f7fc] hover:text-[#1a1a2e]"
                      >
                        Pendentes
                      </Link>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <MuralAvisosClient
        grupos={grupos.map((g) => ({ id: g.id, nome: g.nome }))}
      />
    </div>
  );
}

export default function InicioPage() {
  return (
    <Suspense
      fallback={<p className="text-sm text-zinc-500">Carregando...</p>}
    >
      <InicioConteudo />
    </Suspense>
  );
}
