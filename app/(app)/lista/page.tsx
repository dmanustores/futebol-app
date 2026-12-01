import { Suspense } from "react";
import { ListaJogoClient } from "@/src/components/ListaJogoClient";

export default function ListaPage() {
  return (
    <Suspense
      fallback={<p className="text-sm text-zinc-500">Carregando lista...</p>}
    >
      <ListaJogoClient />
    </Suspense>
  );
}
