import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getDb } from "@/src/server/db";
import { obterSessao } from "@/src/server/auth/sessao";
import { AppNav } from "@/src/components/AppNav";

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

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <AppNav
        nomeUsuario={sessao.usuario.nome}
        podeGestao={podeGestao}
        isSuperadmin={sessao.usuario.is_superadmin}
      />
      <main className="flex-1 p-4 pb-20 md:p-8 md:pb-8">{children}</main>
    </div>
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
