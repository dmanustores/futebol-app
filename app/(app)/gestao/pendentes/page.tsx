import { Suspense } from "react";
import { PendentesClient } from "@/src/components/PendentesClient";

export default function PendentesPage() {
  return (
    <Suspense
      fallback={<p className="text-sm text-zinc-500">Carregando...</p>}
    >
      <PendentesClient />
    </Suspense>
  );
}
