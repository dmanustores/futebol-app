import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppLoader } from "@/src/components/AppLoader";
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
    <Suspense fallback={<AppLoader telaCheia mensagem="Abrindo Peneira FC..." />}>
      <RedirecionarInicial />
    </Suspense>
  );
}
