import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Shield,
} from "lucide-react";
import { formatarMesReferencia } from "@/src/domain/caixa";
import {
  extrairConfigGrupo,
  formatarDiaSemana,
  renderizarMensagemWhatsapp,
  WHATSAPP_MENSAGENS_PADRAO,
  type GrupoConfigDados,
} from "@/src/schemas/grupos";
import { selecionarFraseBoasVindas } from "@/src/domain/mensagens-catalogo";
import { obterSaldoPublicoGrupo } from "@/src/server/caixa";
import { getDb } from "@/src/server/db";
import { ehModoJogadorSimulado, obterSessao } from "@/src/server/auth/sessao";
import { obterEstatisticasTemporadaUsuario } from "@/src/server/temporada";
import { AppLoader } from "@/src/components/AppLoader";
import { MapaLinksIcones } from "@/src/components/MapaLinksIcones";
import { MuralAvisosClient } from "@/src/components/MuralAvisosClient";
import { NotificacoesPushCard } from "@/src/components/NotificacoesPushCard";
import { PageContainer } from "@/src/components/PageContainer";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";
import { formatarMoedaReal as formatarReal } from "@/src/domain/moeda";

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
        const modoJogadorForcado = ehModoJogadorSimulado(usuario);
        const papeis = modoJogadorForcado
          ? ["Jogador"]
          : [
              m.papel_adm ? "ADM" : null,
              !m.papel_adm && m.papel_fiscal ? "FISCAL" : null,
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

  const [grupos, statsTemporada] = await Promise.all([
    Promise.all(
      gruposBase.map(async (g) => ({
        ...g,
        saldoCaixa: await obterSaldoPublicoGrupo(g.id, g.fuso),
      })),
    ),
    obterEstatisticasTemporadaUsuario(usuario.id, usuario.nome),
  ]);

  const primeiroNome = usuario.nome.trim().split(/\s+/)[0] || usuario.nome;
  const grupoPrincipal = grupos[0] ?? null;
  const fraseBoasVindas = grupoPrincipal
    ? renderizarMensagemWhatsapp(
        selecionarFraseBoasVindas({
          plano: grupoPrincipal.config.plano ?? "pro",
          variantesCustom:
            grupoPrincipal.config.whatsapp_mensagens_variantes?.boas_vindas,
          frasePadrao: WHATSAPP_MENSAGENS_PADRAO.boas_vindas,
        }),
        { grupo: grupoPrincipal.nome },
      )
    : WHATSAPP_MENSAGENS_PADRAO.boas_vindas;

  return (
    <PageContainer variante="padrao" className="space-y-6">
      <div className="grid grid-cols-1 gap-6 min-[1440px]:grid-cols-12 min-[1440px]:items-start">
        <div className="space-y-6 min-[1440px]:col-span-6">
          {/* Hero Card de boas-vindas */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#021849] via-[#06204f] to-[#0a2a6b] p-5 text-white shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Olá, {primeiroNome}!
            </h1>
            <p className="max-w-md text-sm text-[#c5d5e9]">
              {fraseBoasVindas}
            </p>
          </div>
          {grupoPrincipal && (
            <span className="rounded-full border border-[#38c6ff]/30 bg-[#0066e6]/30 px-3 py-1 text-xs font-semibold text-[#38c6ff]">
              {grupoPrincipal.papel}
            </span>
          )}
        </div>
      </section>

      {/* Hub 2x2 estilo app nativo com gradientes */}
      {grupoPrincipal && (
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-base font-bold tracking-tight text-[#1a1a2e]">
              Acesso rápido
            </h2>
            <span className="text-xs font-medium text-[#5a6270]">
              {grupoPrincipal.nome}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Link
              href={`/lista?grupoId=${grupoPrincipal.id}`}
              className="group relative flex min-h-28 flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-[#0066e6] via-[#0055cc] to-[#023c94] p-4 text-white shadow-sm transition active:scale-[0.98] hover:shadow-md"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20">
                  <ClipboardList size={ICON_SIZE.md} strokeWidth={ICON_STROKE} aria-hidden="true" />
                </span>
                <ArrowRight
                  size={ICON_SIZE.sm}
                  strokeWidth={ICON_STROKE}
                  className="text-white/80 transition group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </div>
              <div className="mt-3">
                <p className="text-sm font-extrabold tracking-tight text-white">
                  Lista do jogo
                </p>
                <p className="mt-0.5 text-xs text-white/85">
                  Vagas e presença
                </p>
              </div>
            </Link>

            <Link
              href={`/minha-inscricao?grupoId=${grupoPrincipal.id}`}
              className="group relative flex min-h-28 flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-[#053b73] via-[#075094] to-[#0b6ec2] p-4 text-white shadow-sm transition active:scale-[0.98] hover:shadow-md"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20">
                  <CheckCircle2 size={ICON_SIZE.md} strokeWidth={ICON_STROKE} aria-hidden="true" />
                </span>
                <ArrowRight
                  size={ICON_SIZE.sm}
                  strokeWidth={ICON_STROKE}
                  className="text-white/80 transition group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </div>
              <div className="mt-3">
                <p className="text-sm font-extrabold tracking-tight text-white">
                  Minha inscrição
                </p>
                <p className="mt-0.5 text-xs text-white/85">
                  Confirmar e Pix
                </p>
              </div>
            </Link>

            <Link
              href={`/times?grupoId=${grupoPrincipal.id}`}
              className="group relative flex min-h-28 flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-[#021849] via-[#0a2a6b] to-[#113d8f] p-4 text-white shadow-sm transition active:scale-[0.98] hover:shadow-md"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-[#38c6ff] ring-1 ring-[#38c6ff]/35">
                  <Shield size={ICON_SIZE.md} strokeWidth={ICON_STROKE} aria-hidden="true" />
                </span>
                <ArrowRight
                  size={ICON_SIZE.sm}
                  strokeWidth={ICON_STROKE}
                  className="text-[#38c6ff] transition group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </div>
              <div className="mt-3">
                <p className="text-sm font-extrabold tracking-tight text-white">
                  Times sorteados
                </p>
                <p className="mt-0.5 text-xs text-[#c5d5e9]">
                  Escalação da rodada
                </p>
              </div>
            </Link>

            <Link
              href={`/partidas?grupoId=${grupoPrincipal.id}`}
              className="group relative flex min-h-28 flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-[#0d3b66] via-[#0f5288] to-[#1474b8] p-4 text-white shadow-sm transition active:scale-[0.98] hover:shadow-md"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20">
                  <Clock3 size={ICON_SIZE.md} strokeWidth={ICON_STROKE} aria-hidden="true" />
                </span>
                <ArrowRight
                  size={ICON_SIZE.sm}
                  strokeWidth={ICON_STROKE}
                  className="text-white/80 transition group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </div>
              <div className="mt-3">
                <p className="text-sm font-extrabold tracking-tight text-white">
                  Partidas ao vivo
                </p>
                <p className="mt-0.5 text-xs text-white/85">
                  Placar e histórico
                </p>
              </div>
            </Link>
          </div>
        </section>
      )}

      {/* Notificações push bem acima para garantir que o jogador ative */}
      <NotificacoesPushCard />

      {/* Card Sua Temporada */}
      <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#0066e6]">
              Temporada {statsTemporada.ano}
            </p>
            <h2 className="text-base font-extrabold tracking-tight text-[#1a1a2e]">
              Sua temporada
            </h2>
          </div>
          <Link
            href="/perfil"
            className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] px-3.5 py-2 text-xs font-bold text-[#0066e6] transition hover:bg-[#d6ebff]"
          >
            Ver carta →
          </Link>
        </div>

        <div className="mt-4 grid grid-cols-4 gap-2">
          <div className="rounded-xl bg-[#f4f7fc] px-2 py-2.5 text-center dark:bg-[#071633]">
            <p className="font-mono text-lg font-black text-[#1a1a2e] dark:text-[#f1f5f9]">
              {statsTemporada.rodadas}
            </p>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#5a6270] dark:text-[#9fb3d1]">
              Rodadas
            </p>
            {statsTemporada.posicoes?.rodadas && (
              <p className="mt-0.5 font-mono text-[11px] font-bold text-[#0066e6] dark:text-[#38c6ff]">
                {statsTemporada.posicoes.rodadas}º
              </p>
            )}
          </div>
          <div className="rounded-xl bg-[#f4f7fc] px-2 py-2.5 text-center dark:bg-[#071633]">
            <p className="font-mono text-lg font-black text-[#0066e6] dark:text-[#38c6ff]">
              {statsTemporada.gols}
            </p>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#5a6270] dark:text-[#9fb3d1]">
              Gols
            </p>
            {statsTemporada.posicoes?.gols && (
              <p className="mt-0.5 font-mono text-[11px] font-bold text-[#0066e6] dark:text-[#38c6ff]">
                {statsTemporada.posicoes.gols}º
              </p>
            )}
          </div>
          <div className="rounded-xl bg-[#f4f7fc] px-2 py-2.5 text-center dark:bg-[#071633]">
            <p className="font-mono text-lg font-black text-[#1a1a2e] dark:text-[#f1f5f9]">
              {statsTemporada.assistencias}
            </p>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#5a6270] dark:text-[#9fb3d1]">
              Assist.
            </p>
            {statsTemporada.posicoes?.assistencias && (
              <p className="mt-0.5 font-mono text-[11px] font-bold text-[#0066e6] dark:text-[#38c6ff]">
                {statsTemporada.posicoes.assistencias}º
              </p>
            )}
          </div>
          <div className="rounded-xl bg-[#f4f7fc] px-2 py-2.5 text-center dark:bg-[#071633]">
            <p className="font-mono text-lg font-black text-emerald-600 dark:text-emerald-400">
              {statsTemporada.vitorias}
            </p>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#5a6270] dark:text-[#9fb3d1]">
              Vitórias
            </p>
            {statsTemporada.posicoes?.vitorias && (
              <p className="mt-0.5 font-mono text-[11px] font-bold text-[#0066e6] dark:text-[#38c6ff]">
                {statsTemporada.posicoes.vitorias}º
              </p>
            )}
          </div>
        </div>

        {statsTemporada.partidas > 0 ? (
          <div className="mt-3.5">
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-semibold text-[#5a6270]">
                Aproveitamento em {statsTemporada.partidas}{" "}
                {statsTemporada.partidas === 1 ? "partida" : "partidas"}
              </span>
              <span className="font-extrabold text-[#0066e6]">
                {statsTemporada.aproveitamento}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#e2e8f0] dark:bg-[#132c61]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#0066e6] to-[#38c6ff] transition-all"
                style={{ width: `${Math.min(100, statsTemporada.aproveitamento)}%` }}
              />
            </div>
          </div>
        ) : (
          <p className="mt-3 text-xs text-[#5a6270]">
            Suas estatísticas de gols, assistências e vitórias aparecem aqui
            conforme as partidas da temporada forem encerradas.
          </p>
        )}
      </section>
        </div>

        <div className="space-y-6 min-[1440px]:col-span-6">
          {/* Seus grupos */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-base font-bold tracking-tight text-[#1a1a2e]">
            Seus grupos ({grupos.length})
          </h2>
          {usuario.is_superadmin && (
            <div className="flex flex-wrap items-center gap-4">
              <Link
                href="/superadmin/feedbacks"
                className="tap-target text-xs font-semibold text-[#0066e6] hover:underline"
              >
                Feedbacks →
              </Link>
              <Link
                href="/superadmin/grupos"
                className="tap-target text-xs font-semibold text-[#0066e6] hover:underline"
              >
                Gerenciar grupos →
              </Link>
            </div>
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
                        <span className="rounded-full bg-[#e8f4ff] px-2.5 py-0.5 text-xs font-semibold text-[#0066e6]">
                          {g.papel}
                        </span>
                      </div>
                    </div>

                    {g.saldoCaixa && (
                      <div className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3 py-1.5 text-right">
                        <p className="text-[0.6875rem] font-semibold uppercase tracking-wider text-[#5a6270]">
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
                          <p className="font-semibold uppercase tracking-wider text-[0.6875rem] text-[#5a6270]">
                            Horário do jogo
                          </p>
                          <p className="mt-0.5 text-sm font-semibold text-[#1a1a2e]">
                            {horarioTexto}
                          </p>
                        </div>
                      )}
                      {(g.config.local_nome || g.config.local_url) && (
                        <div>
                          <p className="font-semibold uppercase tracking-wider text-[0.6875rem] text-[#5a6270]">
                            Local
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-sm font-semibold text-[#1a1a2e]">
                            <span>
                              {g.config.local_nome || "Localização cadastrada"}
                            </span>
                            <MapaLinksIcones
                              localUrl={g.config.local_url}
                              localLat={g.config.local_lat}
                              localLng={g.config.local_lng}
                              localNome={g.config.local_nome}
                            />
                          </div>
                        </div>
                      )}
                      {g.config.chave_pix && (
                        <div className="sm:col-span-2">
                          <p className="font-semibold uppercase tracking-wider text-[0.6875rem] text-[#5a6270]">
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
                      className="inline-flex min-h-11 items-center rounded-xl bg-[#0066e6] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#0052bd]"
                    >
                      Lista
                    </Link>
                    <Link
                      href={`/minha-inscricao?grupoId=${g.id}`}
                      className="inline-flex min-h-11 items-center rounded-xl border border-[#bfdbfe] bg-[#e8f4ff] px-4 py-2 text-xs font-bold text-[#0066e6] transition hover:bg-[#d6ebff]"
                    >
                      Inscrição
                    </Link>
                    <Link
                      href={`/times?grupoId=${g.id}`}
                      className="inline-flex min-h-11 items-center rounded-xl border border-[#e2e8f0] bg-white px-4 py-2 text-xs font-semibold text-[#1a1a2e] transition hover:bg-[#f4f7fc]"
                    >
                      Times
                    </Link>
                    {(usuario.is_superadmin || g.papel.includes("ADM")) && (
                      <Link
                        href={`/gestao/configuracoes?grupoId=${g.id}`}
                        className="inline-flex min-h-11 items-center rounded-xl border border-[#e2e8f0] bg-white px-3.5 py-2 text-xs font-semibold text-[#5a6270] transition hover:bg-[#f4f7fc] hover:text-[#1a1a2e]"
                      >
                        Configurações
                      </Link>
                    )}
                    {(usuario.is_superadmin ||
                      g.papel.includes("ADM") ||
                      g.papel.includes("FISCAL")) && (
                      <Link
                        href={`/gestao/pendentes?grupoId=${g.id}`}
                        className="inline-flex min-h-11 items-center rounded-xl border border-[#e2e8f0] bg-white px-3.5 py-2 text-xs font-semibold text-[#5a6270] transition hover:bg-[#f4f7fc] hover:text-[#1a1a2e]"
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
      </div>
    </PageContainer>
  );
}

export default function InicioPage() {
  return (
    <Suspense fallback={<AppLoader mensagem="Carregando início..." />}>
      <InicioConteudo />
    </Suspense>
  );
}
