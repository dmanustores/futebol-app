import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ehModoJogadorSimulado, obterSessao } from "@/src/server/auth/sessao";
import { listarGruposDoUsuario } from "@/src/server/grupos-usuario";
import {
  resolverPermissoesGrupo,
  temAlgumaPermissaoGestao,
} from "@/src/domain/permissoes";
import { AppLoader } from "@/src/components/AppLoader";
import {
  GestaoNavProvider,
  GestaoTabs,
  GestaoVoltarRodape,
} from "@/src/components/GestaoTabs";
import { PageContainer } from "@/src/components/PageContainer";

async function GestaoGuard({ children }: { children: React.ReactNode }) {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");

  if (ehModoJogadorSimulado(sessao.usuario)) {
    redirect("/inicio");
  }

  if (!sessao.usuario.is_superadmin) {
    const grupos = await listarGruposDoUsuario(sessao.usuario).catch(() => []);
    const permitido = grupos.some((g) =>
      temAlgumaPermissaoGestao({
        papelAdm: Boolean(g.papel_adm),
        papelFiscal: Boolean(g.papel_fiscal),
        permissoes: resolverPermissoesGrupo(g.config?.permissoes),
      }),
    );
    if (!permitido) {
      redirect("/inicio");
    }
  }

  return (
    <PageContainer variante="largo">
      <GestaoNavProvider>
        <GestaoTabs />
        {children}
        <GestaoVoltarRodape />
      </GestaoNavProvider>
    </PageContainer>
  );
}

export default function GestaoLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<AppLoader mensagem="Carregando gestão..." />}>
      <GestaoGuard>{children}</GestaoGuard>
    </Suspense>
  );
}
