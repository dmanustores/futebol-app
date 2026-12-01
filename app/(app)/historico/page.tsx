import { Suspense } from "react";
import { HistoricoClient } from "@/src/components/HistoricoClient";

export default function HistoricoPage() {
  return (
    <Suspense
      fallback={
        <p className="text-sm text-zinc-500">Carregando histórico...</p>
      }
    >
      <HistoricoClient />
    </Suspense>
  );
}
