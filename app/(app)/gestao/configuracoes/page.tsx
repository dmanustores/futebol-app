import { Suspense } from "react";
import { ConfiguracoesGrupoClient } from "@/src/components/ConfiguracoesGrupoClient";

export default function ConfiguracoesGrupoPage() {
  return (
    <Suspense
      fallback={<p className="text-sm text-zinc-500">Carregando...</p>}
    >
      <ConfiguracoesGrupoClient />
    </Suspense>
  );
}
