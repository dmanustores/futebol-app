import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { obterSessao } from "@/src/server/auth/sessao";
import { SuperadminNav } from "@/src/components/SuperadminNav";

async function SuperadminShell({ children }: { children: React.ReactNode }) {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  if (sessao.usuario.senha_temporaria) redirect("/trocar-senha");
  if (!sessao.usuario.is_superadmin) redirect("/inicio");

  return (
    <div className="min-h-screen bg-[#f5f7fa]">
      <header className="bg-gradient-to-r from-[#03173d] to-[#0a2a5e] text-white shadow-sm">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-3.5">
          <div className="flex flex-wrap items-center gap-4">
            <span className="text-sm font-extrabold tracking-tight text-white">
              Superadmin{" "}
              <span className="font-semibold text-[#8de6ad]">
                · Lista de Futebol
              </span>
            </span>
            <SuperadminNav />
          </div>
          <Link
            href="/inicio"
            className="rounded-xl border border-[#3c506f] bg-[#03173d]/50 px-3 py-1.5 text-xs font-semibold text-[#c5d5e9] transition hover:bg-[#03173d] hover:text-white"
          >
            ← Voltar ao app
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-5xl p-4 md:p-8">{children}</main>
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
