import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getDb } from "@/src/server/db";
import { ehModoJogadorSimulado, obterSessao } from "@/src/server/auth/sessao";
import { listarPendentesDoUsuario } from "@/src/server/pendentes";
import { AppLoader } from "@/src/components/AppLoader";
import { AppNav } from "@/src/components/AppNav";
import { InstalarAppBanner } from "@/src/components/InstalarAppBanner";
import { PullToRefresh } from "@/src/components/PullToRefresh";
import { RotaRastreador } from "@/src/components/RotaRastreador";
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

  let podeGestao = sessao.usuario.is_superadmin;
  let gruposNav: Array<{ id: string; nome: string }> = [];

  if (sessao.usuario.is_superadmin) {
    const { data: todosGrupos } = await getDb()
      .from("grupos")
      .select("id, nome")
      .order("criado_em", { ascending: false });
    gruposNav = (todosGrupos ?? []).map((g) => ({
      id: g.id as string,
      nome: g.nome as string,
    }));
  } else {
    const { data: membros } = await getDb()
      .from("membros")
      .select("papel_adm, papel_fiscal, grupos!inner(id, nome)")
      .eq("usuario_id", sessao.usuario.id)
      .eq("status", "ativo");

    const modoJogadorForcado = ehModoJogadorSimulado(sessao.usuario);
    podeGestao = modoJogadorForcado
      ? false
      : (membros ?? []).some((m) => m.papel_adm || m.papel_fiscal);
    gruposNav = (membros ?? []).map((m) => {
      const g = Array.isArray(m.grupos) ? m.grupos[0] : m.grupos;
      return { id: g.id as string, nome: g.nome as string };
    });
  }

  const pendentesIniciais = podeGestao
    ? await listarPendentesDoUsuario(sessao.usuario)
    : [];

  return (
    <PendentesNotificacaoProvider
      podeGestao={podeGestao}
      pendentesIniciais={pendentesIniciais}
    >
      <div className="flex min-h-screen flex-col overflow-x-clip bg-[#f4f7fc] dark:bg-[#040b18] lg:flex-row">
        <AppNav
          nomeUsuario={sessao.usuario.nome}
          podeGestao={podeGestao}
          isSuperadmin={sessao.usuario.is_superadmin}
          podeAlternarModo={sessao.usuario.is_superadmin_real}
          modoVisualizacao={sessao.usuario.modo_visualizacao}
          grupos={gruposNav}
        />
        <main className="min-w-0 flex-1 px-4 pt-[calc(3.5rem+env(safe-area-inset-top)+1.25rem)] pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:px-6 lg:p-8 lg:pb-10">
          <PullToRefresh />
          <RotaRastreador />
          <InstalarAppBanner modo="app" />
          <NovidadeModalClient />
          <PendentesBannerInsistente />
          {children}
        </main>
      </div>
    </PendentesNotificacaoProvider>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<AppLoader telaCheia mensagem="Abrindo Peneira FC..." />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
