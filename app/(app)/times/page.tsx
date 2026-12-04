import { Suspense } from "react";
import { AppLoader } from "@/src/components/AppLoader";
import { TimesClient } from "@/src/components/TimesClient";

export default function TimesPage() {
  return (
    <Suspense fallback={<AppLoader mensagem="Carregando times..." />}>
      <TimesClient />
    </Suspense>
  );
}
