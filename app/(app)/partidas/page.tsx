import { Suspense } from "react";
import { AppLoader } from "@/src/components/AppLoader";
import { PartidasClient } from "@/src/components/PartidasClient";

export default function PartidasPage() {
  return (
    <Suspense fallback={<AppLoader mensagem="Carregando partidas..." />}>
      <PartidasClient />
    </Suspense>
  );
}
