import { Suspense } from "react";
import { redirect } from "next/navigation";
import { obterSessao } from "@/src/server/auth/sessao";
import { AppLoader } from "@/src/components/AppLoader";
import { TrocarSenhaForm } from "@/src/components/TrocarSenhaForm";

async function TrocarSenhaConteudo() {
  const sessao = await obterSessao();
  if (!sessao) {
    redirect("/login");
  }

  return (
    <div className="w-full max-w-sm rounded-2xl border border-[#e2e8f0] bg-white p-6 shadow-xl sm:p-7">
      <h1 className="text-xl font-extrabold tracking-tight text-[#1a1a2e]">
        Trocar senha
      </h1>
      <p className="mt-1 mb-5 text-sm text-[#5a6270]">
        {sessao.usuario.senha_temporaria
          ? "Você entrou com uma senha temporária. Defina uma nova senha para continuar."
          : "Escolha uma nova senha para sua conta."}
      </p>
      <TrocarSenhaForm obrigatoria={sessao.usuario.senha_temporaria} />
    </div>
  );
}

export default function TrocarSenhaPage() {
  return (
    <main className="flex flex-1 items-center justify-center bg-gradient-to-b from-[#021849] via-[#06204f] to-[#0a2a6b] px-4 py-10">
      <Suspense fallback={<AppLoader telaCheia mensagem="Carregando..." />}>
        <TrocarSenhaConteudo />
      </Suspense>
    </main>
  );
}
