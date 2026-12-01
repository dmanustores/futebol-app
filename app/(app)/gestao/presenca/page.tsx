import { Suspense } from "react";
import { PresencaGestaoClient } from "@/src/components/PresencaGestaoClient";

export default function PresencaGestaoPage() {
  return (
    <Suspense
      fallback={<p className="text-sm text-zinc-500">Carregando...</p>}
    >
      <PresencaGestaoClient />
    </Suspense>
  );
}
