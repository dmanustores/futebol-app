import { Suspense } from "react";
import { SorteioGestaoClient } from "@/src/components/SorteioGestaoClient";

export default function SorteioGestaoPage() {
  return (
    <Suspense
      fallback={<p className="text-sm text-zinc-500">Carregando...</p>}
    >
      <SorteioGestaoClient />
    </Suspense>
  );
}
