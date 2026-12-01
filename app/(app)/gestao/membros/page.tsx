import { Suspense } from "react";
import { MembrosGestaoClient } from "@/src/components/MembrosGestaoClient";

export default function MembrosGestaoPage() {
  return (
    <Suspense
      fallback={<p className="text-sm text-zinc-500">Carregando...</p>}
    >
      <MembrosGestaoClient />
    </Suspense>
  );
}
