import { Suspense } from "react";
import { CadastroForm } from "@/src/components/CadastroForm";

async function CadastroConteudo({
  params,
}: {
  params: Promise<{ codigoConvite: string }>;
}) {
  const { codigoConvite } = await params;
  return <CadastroForm codigoConvite={codigoConvite} />;
}

export default function CadastroPage({
  params,
}: {
  params: Promise<{ codigoConvite: string }>;
}) {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-8">
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <Suspense
          fallback={
            <p className="text-center text-sm text-zinc-500">Carregando...</p>
          }
        >
          <CadastroConteudo params={params} />
        </Suspense>
      </div>
    </main>
  );
}
