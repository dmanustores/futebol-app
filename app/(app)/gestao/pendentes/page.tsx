import { Suspense } from "react";
import { AppLoader } from "@/src/components/AppLoader";
import { PendentesClient } from "@/src/components/PendentesClient";

export default function PendentesPage() {
  return (
    <Suspense fallback={<AppLoader mensagem="Carregando pendentes..." />}>
      <PendentesClient />
    </Suspense>
  );
}
