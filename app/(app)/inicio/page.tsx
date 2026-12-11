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
import { obterSessao } from "@/src/server/auth/sessao";
import { listarGruposDoUsuario } from "@/src/server/grupos-usuario";
import {
  obterEstatisticasTemporadaPorGrupo,
  obterEstatisticasTemporadaUsuario,
} from "@/src/server/temporada";
import { AppLoader } from "@/src/components/AppLoader";
import { MuralAvisosClient } from "@/src/components/MuralAvisosClient";
import { NotificacoesPushCard } from "@/src/components/NotificacoesPushCard";
import { PageContainer } from "@/src/components/PageContainer";
import {
  SeusGruposInicioClient,
  type GrupoInicioResumo,
} from "@/src/components/SeusGruposInicioClient";
import { SuaTemporadaInicioClient } from "@/src/components/SuaTemporadaInicioClient";
import { ICON_SIZE, ICON_STROKE } from "@/src/components/uiTokens";
import { formatarMoedaReal as formatarReal } from "@/src/domain/moeda";

async function InicioConteudo() {
  const sessao = await obterSessao();
  if (!sessao) return null;

  const usuario = sessao.usuario;
  const gruposUsuario = await listarGruposDoUsuario(usuario).catch(() => []);

  const gruposBase: {
    id: string;
    nome: string;
    fuso: string;
    papel: string;
    config: GrupoConfigDados;
  }[] = gruposUsuario.map((g) => {
    const papeis = usuario.is_superadmin
      ? ["Superadmin"]
      : [
          g.papel_adm ? "ADM" : null,
          !g.papel_adm && g.papel_fiscal ? "FISCAL" : null,
          "Jogador",
        ].filter(Boolean);
    return {
      id: g.id,
      nome: g.nome,
      fuso: g.fuso,
      papel: papeis.join(" · "),
      config: extrairConfigGrupo(g.config),
    };
  });

  const [grupos, statsPorGrupo, statsFallback] = await Promise.all([
    Promise.all(
      gruposBase.map(async (g) => ({
        ...g,
        saldoCaixa: await obterSaldoPublicoGrupo(g.id, g.fuso),
      })),
    ),
    obterEstatisticasTemporadaPorGrupo(
      usuario.id,
      usuario.nome,
      gruposBase.map((g) => g.id),
    ),
    gruposBase.length === 0
      ? obterEstatisticasTemporadaUsuario(usuario.id, usuario.nome)
      : Promise.resolve(null),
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
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 xl:items-start">
        <div className="space-y-6 xl:col-span-6">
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

      {/* Card Sua Temporada filtrado pelo grupo ativo */}
      <SuaTemporadaInicioClient
        grupos={grupos.map((g) => ({ id: g.id, nome: g.nome }))}
        statsPorGrupo={statsPorGrupo}
        statsFallback={
          statsFallback ??
          statsPorGrupo[grupos[0]?.id ?? ""] ?? {
            ano: new Date().getFullYear(),
            apelido: primeiroNome,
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
      />
        </div>

        <div className="space-y-6 xl:col-span-6">
          {/* Seus grupos (cards compactos expansíveis) */}
          <SeusGruposInicioClient
            isSuperadmin={usuario.is_superadmin}
            grupos={grupos.map((g): GrupoInicioResumo => {
              const diaTexto = formatarDiaSemana(g.config.dia_jogo);
              const horarioTexto = [
                diaTexto,
                g.config.hora_jogo ? `às ${g.config.hora_jogo}` : null,
              ]
                .filter(Boolean)
                .join(" ");
              return {
                id: g.id,
                nome: g.nome,
                papel: g.papel,
                horarioTexto,
                localNome: g.config.local_nome ?? "",
                localUrl: g.config.local_url ?? "",
                localLat: g.config.local_lat ?? null,
                localLng: g.config.local_lng ?? null,
                chavePix: g.config.chave_pix ?? "",
                saldoCaixaTexto: g.saldoCaixa
                  ? formatarReal(g.saldoCaixa.saldoAtual)
                  : null,
                saldoCaixaPositivo: g.saldoCaixa
                  ? g.saldoCaixa.saldoAtual >= 0
                  : true,
                saldoCaixaMesLabel: g.saldoCaixa
                  ? formatarMesReferencia(g.saldoCaixa.ano, g.saldoCaixa.mes)
                  : null,
                podeConfigurar:
                  usuario.is_superadmin || g.papel.includes("ADM"),
                podeVerPendentes:
                  usuario.is_superadmin ||
                  g.papel.includes("ADM") ||
                  g.papel.includes("FISCAL"),
              };
            })}
          />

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
