import { redirect } from "next/navigation";

export default async function HistoricoPage({
  searchParams,
}: {
  searchParams: Promise<{ grupoId?: string }>;
}) {
  const { grupoId } = await searchParams;
  const destino = grupoId
    ? `/partidas?aba=historico&grupoId=${encodeURIComponent(grupoId)}`
    : "/partidas?aba=historico";
  redirect(destino);
}
