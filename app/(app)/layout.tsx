import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getDb } from "@/src/server/db";
import { obterSessao } from "@/src/server/auth/sessao";
import { listarPendentesDoUsuario } from "@/src/server/pendentes";
import { AppNav } from "@/src/components/AppNav";
import { InstalarAppBanner } from "@/src/components/InstalarAppBanner";
import { PullToRefresh } from "@/src/components/PullToRefresh";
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
  if (!podeGestao) {
    const { data: membros } = await getDb()
      .from("membros")
      .select("papel_adm, papel_fiscal")
      .eq("usuario_id", sessao.usuario.id)
      .eq("status", "ativo");

    podeGestao = (membros ?? []).some((m) => m.papel_adm || m.papel_fiscal);
  }

  const pendentesIniciais = podeGestao
    ? await listarPendentesDoUsuario(sessao.usuario)
    : [];

  return (
    <PendentesNotificacaoProvider
      podeGestao={podeGestao}
      pendentesIniciais={pendentesIniciais}
    >
      <div className="flex min-h-screen flex-col overflow-x-clip bg-[#f4f7fc] md:flex-row">
        <AppNav
          nomeUsuario={sessao.usuario.nome}
          podeGestao={podeGestao}
          isSuperadmin={sessao.usuario.is_superadmin}
          podeAlternarModo={sessao.usuario.is_superadmin_real}
          modoVisualizacao={sessao.usuario.modo_visualizacao}
        />
        <main className="min-w-0 flex-1 px-4 pt-[calc(3.5rem+env(safe-area-inset-top)+1.25rem)] pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:p-8 md:pb-10">
          <PullToRefresh />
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
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center p-8 text-sm text-zinc-500">
          Carregando...
        </div>
      }
    >
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
