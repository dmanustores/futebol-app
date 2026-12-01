"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

interface Props {
  nomeUsuario: string;
  podeGestao: boolean;
  isSuperadmin: boolean;
}

export function AppNav({ nomeUsuario, podeGestao, isSuperadmin }: Props) {
  const pathname = usePathname();
  const router = useRouter();

  const itens = [
    { href: "/inicio", label: "Início" },
    { href: "/lista", label: "Lista" },
    { href: "/minha-inscricao", label: "Inscrição" },
    { href: "/times", label: "Times" },
    ...(podeGestao ? [{ href: "/gestao/pendentes", label: "Gestão" }] : []),
    ...(isSuperadmin ? [{ href: "/superadmin/grupos", label: "Admin" }] : []),
    { href: "/perfil", label: "Perfil" },
  ];

  async function sair() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  return (
    <>
      {/* Barra lateral no computador */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-zinc-200 bg-white p-4 md:flex">
        <div className="mb-6">
          <p className="text-lg font-bold text-emerald-700">Lista de Futebol</p>
          <p className="truncate text-xs text-zinc-500">{nomeUsuario}</p>
        </div>

        <nav className="flex flex-1 flex-col gap-1">
          {itens.map((item) => {
            const ativo =
              pathname === item.href ||
              (item.href !== "/inicio" && pathname.startsWith(item.href.split("/").slice(0, 2).join("/")));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                  ativo
                    ? "bg-emerald-50 text-emerald-800"
                    : "text-zinc-700 hover:bg-zinc-100"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={sair}
          className="mt-4 rounded-lg border border-zinc-200 px-3 py-2 text-left text-sm font-medium text-zinc-600 transition hover:bg-zinc-100"
        >
          Sair
        </button>
      </aside>

      {/* Cabeçalho simples no celular */}
      <header className="flex items-center justify-between border-b border-zinc-200 bg-white px-4 py-3 md:hidden">
        <span className="font-bold text-emerald-700">Lista de Futebol</span>
        <button
          type="button"
          onClick={sair}
          className="text-xs font-medium text-zinc-500 hover:text-zinc-900"
        >
          Sair
        </button>
      </header>

      {/* Navegação inferior no celular */}
      <nav className="fixed inset-x-0 bottom-0 z-20 flex border-t border-zinc-200 bg-white md:hidden">
        {itens.map((item) => {
          const ativo =
            pathname === item.href ||
            (item.href !== "/inicio" &&
              pathname.startsWith(item.href.split("/").slice(0, 2).join("/")));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex-1 py-3 text-center text-xs font-medium ${
                ativo ? "text-emerald-700" : "text-zinc-500"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
