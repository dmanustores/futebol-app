import { Suspense } from "react";
import { MinhaInscricaoClient } from "@/src/components/MinhaInscricaoClient";

export default function MinhaInscricaoPage() {
  return (
    <Suspense
      fallback={<p className="text-sm text-zinc-500">Carregando...</p>}
    >
      <MinhaInscricaoClient />
    </Suspense>
  );
}
