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
    <main className="flex flex-1 items-center justify-center bg-gradient-to-b from-[#03173d] via-[#06204f] to-[#0a2a5e] px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-[#e2e8f0] bg-white p-6 shadow-xl sm:p-7">
        <Suspense
          fallback={
            <p className="text-center text-sm text-[#5a6270]">Carregando...</p>
          }
        >
          <CadastroConteudo params={params} />
        </Suspense>
      </div>
    </main>
  );
}
