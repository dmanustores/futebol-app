import { Suspense } from "react";
import { redirect } from "next/navigation";
import { obterSessao } from "@/src/server/auth/sessao";

async function RedirecionarInicial(): Promise<React.ReactNode> {
  const sessao = await obterSessao();
  if (!sessao) {
    redirect("/login");
  }
  if (sessao.usuario.senha_temporaria) {
    redirect("/trocar-senha");
  }
  redirect("/inicio");
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <main className="flex flex-1 items-center justify-center p-8 text-sm text-zinc-500">
          Carregando...
        </main>
      }
    >
      <RedirecionarInicial />
    </Suspense>
  );
}
