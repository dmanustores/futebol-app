import { Suspense } from "react";
import { PartidasClient } from "@/src/components/PartidasClient";

export default function PartidasPage() {
  return (
    <Suspense
      fallback={<p className="text-sm text-zinc-500">Carregando...</p>}
    >
      <PartidasClient />
    </Suspense>
  );
}
