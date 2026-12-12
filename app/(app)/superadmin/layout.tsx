import { Suspense } from "react";
import { redirect } from "next/navigation";
import { obterSessao } from "@/src/server/auth/sessao";
import { AppLoader } from "@/src/components/AppLoader";
import { PageContainer } from "@/src/components/PageContainer";
import { SuperadminNav } from "@/src/components/SuperadminNav";

async function SuperadminGuard({ children }: { children: React.ReactNode }) {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  if (sessao.usuario.senha_temporaria) redirect("/trocar-senha");
  if (!sessao.usuario.is_superadmin) redirect("/inicio");

  return (
    <PageContainer variante="padrao">
      <SuperadminNav />
      {children}
    </PageContainer>
  );
}

export default function SuperadminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<AppLoader mensagem="Carregando painel..." />}>
      <SuperadminGuard>{children}</SuperadminGuard>
    </Suspense>
  );
}
