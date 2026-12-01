import Link from "next/link";

export default function TermosPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <div className="space-y-5 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900">
            Termo de Consentimento e Privacidade (LGPD)
          </h1>
          <p className="mt-1 text-xs text-zinc-500">
            Lista de Futebol · Política curta e transparente
          </p>
        </div>

        <section className="space-y-2 text-sm text-zinc-700">
          <h2 className="font-semibold text-zinc-900">1. Dados coletados</h2>
          <p>
            Coletamos apenas o necessário para organizar os jogos semanais: nome,
            apelido, telefone (WhatsApp), posição (linha ou goleiro), e-mail
            opcional, inscrições, registros de pagamento e presença.
          </p>
        </section>

        <section className="space-y-2 text-sm text-zinc-700">
          <h2 className="font-semibold text-zinc-900">
            2. Visibilidade e segurança
          </h2>
          <p>
            Seu telefone é visível apenas para ADM, fiscal e superadmin do
            grupo. Senhas são armazenadas exclusivamente como hash criptográfico.
            Acessos de superadmin e alterações administrativas ficam registrados
            em logs de auditoria.
          </p>
        </section>

        <section className="space-y-2 text-sm text-zinc-700">
          <h2 className="font-semibold text-zinc-900">
            3. Comprovantes e retenção de dados
          </h2>
          <p>
            Os arquivos de comprovante Pix (imagens/PDF) ficam em armazenamento
            privado e são apagados automaticamente toda quinta-feira às 00:00,
            mantendo apenas o código da transação, data/hora e valor para
            conferência. Jogos e registros com mais de 90 dias são excluídos
            automaticamente.
          </p>
        </section>

        <section className="space-y-2 text-sm text-zinc-700">
          <h2 className="font-semibold text-zinc-900">
            4. Direito de exclusão
          </h2>
          <p>
            Você pode solicitar ao ADM ou superadmin a remoção da sua conta a
            qualquer momento. Seu nome, telefone e e-mail serão anonimizados e
            suas sessões revogadas; apenas valores e datas de pagamento
            permanecem no histórico financeiro até o prazo de retenção de 90
            dias.
          </p>
        </section>

        <div className="pt-2">
          <Link
            href="/inicio"
            className="text-sm font-semibold text-emerald-700 hover:underline"
          >
            ← Voltar ao aplicativo
          </Link>
        </div>
      </div>
    </main>
  );
}
