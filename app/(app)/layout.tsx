import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ehModoJogadorSimulado, obterSessao } from "@/src/server/auth/sessao";
import {
  resolverPermissoesGrupo,
  temAlgumaPermissaoGestao,
  temPermissaoGestao,
} from "@/src/domain/permissoes";
import { listarGruposDoUsuario } from "@/src/server/grupos-usuario";
import { listarPendentesDoUsuario } from "@/src/server/pendentes";
import { AppLoader } from "@/src/components/AppLoader";
import { AppNav } from "@/src/components/AppNav";
import { GruposProvider } from "@/src/components/GruposProvider";
import { InstalarAppBanner } from "@/src/components/InstalarAppBanner";
import { PullToRefresh } from "@/src/components/PullToRefresh";
import { RotaRastreador } from "@/src/components/RotaRastreador";
import { BloqueioSwipeBorda } from "@/src/components/BloqueioSwipeBorda";
import { NovidadeModalClient } from "@/src/components/NovidadeModalClient";
import {
  PendentesBannerInsistente,
  PendentesNotificacaoProvider,
} from "@/src/components/PendentesNotificacaoProvider";

async function AppShell({ children }: { children: React.ReactNode }) {
  const sessao = await obterSessao();
  if (!sessao) {
    redirect("/login");
  }
  if (sessao.usuario.senha_temporaria) {
    redirect("/trocar-senha");
  }

  const [gruposUsuario, pendentesBrutos] = await Promise.all([
    listarGruposDoUsuario(sessao.usuario).catch(() => []),
    ehModoJogadorSimulado(sessao.usuario)
      ? Promise.resolve([])
      : listarPendentesDoUsuario(sessao.usuario).catch(() => []),
  ]);

  const modoJogador = ehModoJogadorSimulado(sessao.usuario);
  const podeGestao =
    sessao.usuario.is_superadmin ||
    gruposUsuario.some((g) =>
      temAlgumaPermissaoGestao({
        isSuperadmin: sessao.usuario.is_superadmin,
        modoJogadorSimulado: modoJogador,
        papelAdm: Boolean(g.papel_adm),
        papelFiscal: Boolean(g.papel_fiscal),
        permissoes: resolverPermissoesGrupo(g.config?.permissoes),
      }),
    );
  const podeVerAlgumPendente =
    sessao.usuario.is_superadmin ||
    gruposUsuario.some((g) =>
      temPermissaoGestao(
        {
          isSuperadmin: sessao.usuario.is_superadmin,
          modoJogadorSimulado: modoJogador,
          papelAdm: Boolean(g.papel_adm),
          papelFiscal: Boolean(g.papel_fiscal),
          permissoes: resolverPermissoesGrupo(g.config?.permissoes),
        },
        "pend.gerenciar",
      ),
    );

  const gruposNav = gruposUsuario.map((g) => ({
    id: g.id,
    nome: g.nome,
    situacaoPlano: {
      planoEfetivo: g.situacaoPlano.planoEfetivo,
      emTrial: g.situacaoPlano.emTrial,
    },
  }));

  const pendentesIniciais = podeVerAlgumPendente ? pendentesBrutos : [];

  return (
    <GruposProvider gruposIniciais={gruposUsuario}>
      <PendentesNotificacaoProvider
        podeGestao={podeGestao}
        pendentesIniciais={pendentesIniciais}
      >
        <div className="flex min-h-screen flex-col bg-[#f4f7fc] dark:bg-[#040b18] lg:flex-row">
          <AppNav
            nomeUsuario={sessao.usuario.nome}
            podeGestao={podeGestao}
            isSuperadmin={sessao.usuario.is_superadmin}
            podeAlternarModo={sessao.usuario.is_superadmin_real}
            modoVisualizacao={sessao.usuario.modo_visualizacao}
            grupos={gruposNav}
          />
          <main className="min-w-0 flex-1 overflow-x-clip px-4 pt-[calc(3.5rem+env(safe-area-inset-top)+1.25rem)] pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:px-6 lg:p-8 lg:pb-10">
            <PullToRefresh />
            <RotaRastreador />
            <BloqueioSwipeBorda />
            <InstalarAppBanner modo="app" />
            <NovidadeModalClient />
            <PendentesBannerInsistente />
            {children}
          </main>
        </div>
      </PendentesNotificacaoProvider>
    </GruposProvider>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<AppLoader telaCheia mensagem="Abrindo Peneira FC..." />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
