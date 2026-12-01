import { Suspense } from "react";
import { TimesClient } from "@/src/components/TimesClient";

export default function TimesPage() {
  return (
    <Suspense
      fallback={<p className="text-sm text-zinc-500">Carregando...</p>}
    >
      <TimesClient />
    </Suspense>
  );
}
