import { Suspense } from "react";
import { formatarMesReferencia } from "@/src/domain/caixa";
import {
  extrairConfigGrupo,
  formatarDiaSemana,
  renderizarMensagemWhatsapp,
  resolverLocalEfetivoJogo,
  WHATSAPP_MENSAGENS_PADRAO,
  type GrupoConfigDados,
  type LocalOverrideJogoInput,
} from "@/src/schemas/grupos";
import { selecionarFraseBoasVindas } from "@/src/domain/mensagens-catalogo";
import { obterSaldoPublicoGrupo } from "@/src/server/caixa";
import { getDb } from "@/src/server/db";
import { ehModoJogadorSimulado, obterSessao } from "@/src/server/auth/sessao";
import {
  resolverPermissoesGrupo,
  temPermissaoGestao,
  temVisibilidadeJogador,
} from "@/src/domain/permissoes";
import { listarGruposDoUsuario } from "@/src/server/grupos-usuario";
import {
  obterEstatisticasTemporadaPorGrupo,
  obterEstatisticasTemporadaUsuario,
} from "@/src/server/temporada";
import { AppLoader } from "@/src/components/AppLoader";
import { AcessoRapidoInicioClient } from "@/src/components/AcessoRapidoInicioClient";
import { InicioHeroClient } from "@/src/components/InicioHeroClient";
import { MuralAvisosClient } from "@/src/components/MuralAvisosClient";
import { NotificacoesPushCard } from "@/src/components/NotificacoesPushCard";
import { PageContainer } from "@/src/components/PageContainer";
import {
  SeusGruposInicioClient,
  type GrupoInicioResumo,
} from "@/src/components/SeusGruposInicioClient";
import { SuaTemporadaInicioClient } from "@/src/components/SuaTemporadaInicioClient";
import { formatarMoedaReal as formatarReal } from "@/src/domain/moeda";

async function InicioConteudo() {
  const sessao = await obterSessao();
  if (!sessao) return null;

  const usuario = sessao.usuario;
  const modoJogadorSimulado = ehModoJogadorSimulado(usuario);
  const gruposUsuario = await listarGruposDoUsuario(usuario).catch(() => []);

  const gruposBase: {
    id: string;
    nome: string;
    fuso: string;
    papel: string;
    papelAdm: boolean;
    papelFiscal: boolean;
    codigoConvite?: string;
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
      papelAdm: Boolean(g.papel_adm),
      papelFiscal: Boolean(g.papel_fiscal),
      codigoConvite: modoJogadorSimulado ? undefined : g.codigo_convite,
      config: extrairConfigGrupo(g.config),
    };
  });

  const idsGrupos = gruposBase.map((g) => g.id);
  const [grupos, statsPorGrupo, statsFallback, jogosAtivosRes] =
    await Promise.all([
      Promise.all(
        gruposBase.map(async (g) => ({
          ...g,
          saldoCaixa: await obterSaldoPublicoGrupo(g.id, g.fuso),
        })),
      ),
      obterEstatisticasTemporadaPorGrupo(usuario.id, usuario.nome, idsGrupos),
      gruposBase.length === 0
        ? obterEstatisticasTemporadaUsuario(usuario.id, usuario.nome)
        : Promise.resolve(null),
      idsGrupos.length > 0
        ? getDb()
            .from("jogos")
            .select(
              "grupo_id, local_override_nome, local_override_url, local_override_lat, local_override_lng",
            )
            .in("grupo_id", idsGrupos)
            .in("status", [
              "agendado",
              "aberto",
              "fechado",
              "sorteado",
              "em_andamento",
            ])
            .order("data_hora", { ascending: true })
        : Promise.resolve({
            data: [] as Array<
              { grupo_id: string } & LocalOverrideJogoInput
            >,
          }),
    ]);

  const jogoPorGrupo = new Map<string, LocalOverrideJogoInput>();
  for (const j of jogosAtivosRes.data ?? []) {
    if (!jogoPorGrupo.has(j.grupo_id)) {
      jogoPorGrupo.set(j.grupo_id, j);
    }
  }

  const primeiroNome = usuario.nome.trim().split(/\s+/)[0] || usuario.nome;
  const heroGrupos = grupos.map((g) => ({
    id: g.id,
    nome: g.nome,
    papel: g.papel,
    fraseBoasVindas: renderizarMensagemWhatsapp(
      selecionarFraseBoasVindas({
        plano: g.config.plano ?? "pro",
        variantesCustom: g.config.whatsapp_mensagens_variantes?.boas_vindas,
        frasePadrao: WHATSAPP_MENSAGENS_PADRAO.boas_vindas,
      }),
      { grupo: g.nome },
    ),
  }));

  return (
    <PageContainer variante="padrao" className="space-y-6">
      {/* Hero Card de boas-vindas sincronizado com o grupo ativo */}
      <InicioHeroClient
        primeiroNome={primeiroNome}
        grupos={heroGrupos}
        fraseFallback={WHATSAPP_MENSAGENS_PADRAO.boas_vindas}
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 xl:items-stretch">
        <div className="flex flex-col gap-6 xl:col-span-6">
          {/* Hub 2x2 estilo app nativo com gradientes sincronizado com o grupo ativo */}
          <AcessoRapidoInicioClient
            grupos={grupos.map((g) => {
              const ctxPerm = {
                isSuperadmin: usuario.is_superadmin,
                modoJogadorSimulado,
                papelAdm: g.papelAdm,
                papelFiscal: g.papelFiscal,
                permissoes: resolverPermissoesGrupo(g.config.permissoes),
              };
              return {
                id: g.id,
                nome: g.nome,
                mostrarPartidas:
                  temVisibilidadeJogador(ctxPerm, "jog.partidas") ||
                  temVisibilidadeJogador(ctxPerm, "jog.historico"),
              };
            })}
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
              const ctxPerm = {
                isSuperadmin: usuario.is_superadmin,
                modoJogadorSimulado,
                papelAdm: g.papelAdm,
                papelFiscal: g.papelFiscal,
                permissoes: resolverPermissoesGrupo(g.config.permissoes),
              };
              const podeVerPixValor = temVisibilidadeJogador(
                ctxPerm,
                "jog.pix_valor",
              );
              const diaTexto = formatarDiaSemana(g.config.dia_jogo);
              const horarioTexto = [
                diaTexto,
                g.config.hora_jogo ? `às ${g.config.hora_jogo}` : null,
              ]
                .filter(Boolean)
                .join(" ");
              const localEfetivo = resolverLocalEfetivoJogo(
                g.config,
                jogoPorGrupo.get(g.id),
              );
              return {
                id: g.id,
                nome: g.nome,
                papel: g.papel,
                horarioTexto,
                localNome: localEfetivo.local_nome,
                localUrl: localEfetivo.local_url,
                localLat: localEfetivo.local_lat,
                localLng: localEfetivo.local_lng,
                chavePix: podeVerPixValor ? (g.config.chave_pix ?? "") : "",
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
                  temPermissaoGestao(ctxPerm, "cfg.grupo") ||
                  temPermissaoGestao(ctxPerm, "cfg.convidados") ||
                  temPermissaoGestao(ctxPerm, "cfg.bot") ||
                  temPermissaoGestao(ctxPerm, "cfg.editar_jogador"),
                podeVerPendentes: temPermissaoGestao(ctxPerm, "pend.gerenciar"),
                codigoConvite: g.codigoConvite,
              };
            })}
          />

          <MuralAvisosClient
            grupos={grupos.map((g) => {
              const ctxPerm = {
                isSuperadmin: usuario.is_superadmin,
                modoJogadorSimulado,
                papelAdm: g.papelAdm,
                papelFiscal: g.papelFiscal,
                permissoes: resolverPermissoesGrupo(g.config.permissoes),
              };
              return {
                id: g.id,
                nome: g.nome,
                podeVerMural: temVisibilidadeJogador(ctxPerm, "jog.mural_carta"),
                podeCompartilharWpp: temVisibilidadeJogador(
                  ctxPerm,
                  "jog.compartilhar_wpp",
                ),
              };
            })}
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
