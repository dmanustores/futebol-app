import { Suspense } from "react";
import { PlanoGrupoClient } from "@/src/components/PlanoGrupoClient";

export default function GestaoPlanoPage() {
  return (
    <Suspense fallback={null}>
      <PlanoGrupoClient />
    </Suspense>
  );
}
