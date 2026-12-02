import { Suspense } from "react";
import { redirect } from "next/navigation";
import { obterSessao } from "@/src/server/auth/sessao";
import { AppNav } from "@/src/components/AppNav";
import { PullToRefresh } from "@/src/components/PullToRefresh";
import { SuperadminNav } from "@/src/components/SuperadminNav";

async function SuperadminShell({ children }: { children: React.ReactNode }) {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  if (sessao.usuario.senha_temporaria) redirect("/trocar-senha");
  if (!sessao.usuario.is_superadmin) redirect("/inicio");

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-[#f4f7fc] md:flex-row">
      <AppNav
        nomeUsuario={sessao.usuario.nome}
        podeGestao={true}
        isSuperadmin={true}
        podeAlternarModo={sessao.usuario.is_superadmin_real}
        modoVisualizacao={sessao.usuario.modo_visualizacao}
      />
      <main className="min-w-0 flex-1 px-4 pt-[calc(3.5rem+env(safe-area-inset-top)+1.25rem)] pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:p-8 md:pb-10">
        <PullToRefresh />
        <div className="mx-auto max-w-4xl">
          <SuperadminNav />
          {children}
        </div>
      </main>
    </div>
  );
}

export default function SuperadminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center p-8 text-sm text-zinc-500">
          Carregando...
        </div>
      }
    >
      <SuperadminShell>{children}</SuperadminShell>
    </Suspense>
  );
}
