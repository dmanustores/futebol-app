import { Suspense } from "react";
import { LogsGestaoClient } from "@/src/components/LogsGestaoClient";

export default function LogsGestaoPage() {
  return (
    <Suspense
      fallback={<p className="text-sm text-zinc-500">Carregando...</p>}
    >
      <LogsGestaoClient />
    </Suspense>
  );
}
