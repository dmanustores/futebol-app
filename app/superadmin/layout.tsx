import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { obterSessao } from "@/src/server/auth/sessao";

async function SuperadminShell({ children }: { children: React.ReactNode }) {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  if (sessao.usuario.senha_temporaria) redirect("/trocar-senha");
  if (!sessao.usuario.is_superadmin) redirect("/inicio");

  return (
    <div className="min-h-screen bg-zinc-50">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-4">
            <span className="font-bold text-emerald-700">
              Superadmin · Lista de Futebol
            </span>
            <nav className="flex gap-2 text-sm">
              <Link
                href="/superadmin/grupos"
                className="rounded-lg px-3 py-1.5 font-medium text-zinc-700 hover:bg-zinc-100"
              >
                Grupos
              </Link>
              <Link
                href="/superadmin/usuarios"
                className="rounded-lg px-3 py-1.5 font-medium text-zinc-700 hover:bg-zinc-100"
              >
                Usuários
              </Link>
            </nav>
          </div>
          <Link
            href="/inicio"
            className="text-xs font-medium text-zinc-500 hover:text-zinc-900"
          >
            Voltar ao app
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
