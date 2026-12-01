import { Suspense } from "react";
import { redirect } from "next/navigation";
import { obterSessao } from "@/src/server/auth/sessao";
import { TrocarSenhaForm } from "@/src/components/TrocarSenhaForm";

async function TrocarSenhaConteudo() {
  const sessao = await obterSessao();
  if (!sessao) {
    redirect("/login");
  }

  return (
    <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
      <h1 className="text-xl font-bold text-zinc-900">Trocar senha</h1>
      <p className="mt-1 mb-5 text-sm text-zinc-500">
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
    <main className="flex flex-1 items-center justify-center px-4 py-10">
      <Suspense
        fallback={<p className="text-sm text-zinc-500">Carregando...</p>}
      >
        <TrocarSenhaConteudo />
      </Suspense>
    </main>
  );
}
