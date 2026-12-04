import { Suspense } from "react";
import { AppLoader } from "@/src/components/AppLoader";
import { ListaJogoClient } from "@/src/components/ListaJogoClient";

export default function ListaPage() {
  return (
    <Suspense fallback={<AppLoader mensagem="Carregando lista..." />}>
      <ListaJogoClient />
    </Suspense>
  );
}
