import { Suspense } from "react";
import { redirect } from "next/navigation";
import { obterSessao } from "@/src/server/auth/sessao";
import { listarGruposDoUsuario } from "@/src/server/grupos-usuario";
import { AppLoader } from "@/src/components/AppLoader";
import { AppNav } from "@/src/components/AppNav";
import { GruposProvider } from "@/src/components/GruposProvider";
import { PullToRefresh } from "@/src/components/PullToRefresh";
import { SuperadminNav } from "@/src/components/SuperadminNav";
import { PageContainer } from "@/src/components/PageContainer";

async function SuperadminShell({ children }: { children: React.ReactNode }) {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  if (sessao.usuario.senha_temporaria) redirect("/trocar-senha");
  if (!sessao.usuario.is_superadmin) redirect("/inicio");

  const gruposUsuario = await listarGruposDoUsuario(sessao.usuario).catch(
    () => [],
  );
  const gruposNav = gruposUsuario.map((g) => ({
    id: g.id,
    nome: g.nome,
  }));

  return (
    <GruposProvider gruposIniciais={gruposUsuario}>
      <div className="flex min-h-screen flex-col bg-[#f4f7fc] dark:bg-[#040b18] lg:flex-row">
        <AppNav
          nomeUsuario={sessao.usuario.nome}
          podeGestao={true}
          isSuperadmin={true}
          podeAlternarModo={sessao.usuario.is_superadmin_real}
          modoVisualizacao={sessao.usuario.modo_visualizacao}
          grupos={gruposNav}
        />
        <main className="min-w-0 flex-1 overflow-x-clip px-4 pt-[calc(3.5rem+env(safe-area-inset-top)+1.25rem)] pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:px-6 lg:p-8 lg:pb-10">
          <PullToRefresh />
          <PageContainer variante="padrao">
            <SuperadminNav />
            {children}
          </PageContainer>
        </main>
      </div>
    </GruposProvider>
  );
}

export default function SuperadminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<AppLoader telaCheia mensagem="Carregando painel..." />}>
      <SuperadminShell>{children}</SuperadminShell>
    </Suspense>
  );
}
