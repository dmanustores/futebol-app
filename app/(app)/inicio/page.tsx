import { Suspense } from "react";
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
import { AcessoRapidoInicioClient } from "@/src/components/AcessoRapidoInicioClient";
import { MuralAvisosClient } from "@/src/components/MuralAvisosClient";
import { NotificacoesPushCard } from "@/src/components/NotificacoesPushCard";
import { PageContainer } from "@/src/components/PageContainer";
import {
  SeusGruposInicioClient,
  type GrupoInicioResumo,
} from "@/src/components/SeusGruposInicioClient";
import { SuaTemporadaInicioClient } from "@/src/components/SuaTemporadaInicioClient";
import { formatarMoedaReal as formatarReal } from "@/src/domain/moeda";
import { SURFACE_TOKENS } from "@/src/components/uiTokens";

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
      {/* Hero Card de boas-vindas em largura total no topo */}
      <section className={`relative overflow-hidden rounded-2xl p-5 sm:p-6 ${SURFACE_TOKENS.hero}`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-extrabold tracking-tight text-[#0f172a] dark:text-white sm:text-3xl">
              Olá, {primeiroNome}!
            </h1>
            <p className={`max-w-2xl text-sm ${SURFACE_TOKENS.heroSubtitle}`}>
              {fraseBoasVindas}
            </p>
          </div>
          {grupoPrincipal && (
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${SURFACE_TOKENS.heroBadge}`}>
              {grupoPrincipal.papel}
            </span>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 xl:items-stretch">
        <div className="flex flex-col gap-6 xl:col-span-6">
          {/* Hub 2x2 estilo app nativo com gradientes sincronizado com o grupo ativo */}
          <AcessoRapidoInicioClient
            grupos={grupos.map((g) => ({ id: g.id, nome: g.nome }))}
          />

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

        <div className="flex flex-col gap-6 xl:col-span-6">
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
