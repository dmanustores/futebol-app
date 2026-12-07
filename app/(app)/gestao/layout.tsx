import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getDb } from "@/src/server/db";
import { ehModoJogadorSimulado, obterSessao } from "@/src/server/auth/sessao";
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
    const { data: membros } = await getDb()
      .from("membros")
      .select("papel_adm, papel_fiscal")
      .eq("usuario_id", sessao.usuario.id)
      .eq("status", "ativo");

    const permitido = (membros ?? []).some(
      (m) => m.papel_adm || m.papel_fiscal,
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
