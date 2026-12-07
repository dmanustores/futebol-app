import Link from "next/link";

export default function TermosPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <div className="overflow-hidden rounded-2xl border border-[#e2e8f0] bg-white shadow-sm">
        <div className="bg-gradient-to-br from-[#021849] via-[#06204f] to-[#0a2a6b] p-6 text-white">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#38c6ff]">
            Peneira FC · Política curta e transparente
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-white">
            Termo de Consentimento e Privacidade (LGPD)
          </h1>
        </div>

        <div className="space-y-5 p-6">
          <section className="space-y-1.5 text-sm text-[#5a6270]">
            <h2 className="font-bold text-[#1a1a2e]">1. Dados coletados</h2>
            <p>
              Coletamos apenas o necessário para organizar os jogos semanais:
              nome, apelido, telefone (WhatsApp), posição (linha ou goleiro),
              e-mail opcional, inscrições, registros de pagamento e presença.
              Quando você envia um relato em &ldquo;Ajuda e sugestões&rdquo;,
              também registramos o tipo, a mensagem e um print opcional (JPG ou
              PNG) junto ao contexto técnico (caminho da tela, últimas telas
              visitadas no app, tamanho de tela, modo PWA/navegador e
              identificador do navegador), sem gravar URL completa.
            </p>
          </section>

          <section className="space-y-1.5 text-sm text-[#5a6270]">
            <h2 className="font-bold text-[#1a1a2e]">
              2. Visibilidade e segurança
            </h2>
            <p>
              Seu telefone é visível apenas para ADM, FISCAL e superadmin do
              grupo. Senhas são armazenadas exclusivamente como hash
              criptográfico. Acessos de superadmin e alterações administrativas
              ficam registrados em logs de auditoria.
            </p>
          </section>

          <section className="space-y-1.5 text-sm text-[#5a6270]">
            <h2 className="font-bold text-[#1a1a2e]">
              3. Comprovantes e retenção de dados
            </h2>
            <p>
              Os arquivos de comprovante Pix (imagens/PDF) ficam em
              armazenamento privado e são apagados automaticamente toda
              quarta-feira às 23:59, mantendo apenas o código da transação,
              data/hora e valor para conferência. Jogos e registros com mais de
              90 dias, bem como relatos de feedback já resolvidos (e seus prints
              anexados) há mais de 90 dias, são excluídos automaticamente.
              Estatísticas esportivas agregadas por rodada (partidas, gols,
              assistências, vitórias/empates/derrotas e posição em campo, sem
              dados pessoais além do vínculo ao membro) são mantidas para o
              histórico dos jogadores do grupo.
            </p>
          </section>

          <section className="space-y-1.5 text-sm text-[#5a6270]">
            <h2 className="font-bold text-[#1a1a2e]">
              4. Direito de exclusão
            </h2>
            <p>
              Você pode excluir sua própria conta a qualquer momento em Perfil →
              Privacidade e LGPD (ou solicitar ao ADM/superadmin). Seu nome,
              telefone e e-mail serão anonimizados e suas sessões revogadas;
              apenas valores e datas de pagamento permanecem no histórico
              financeiro até o prazo de retenção de 90 dias, e os números
              esportivos agregados ficam sem identificação pessoal.
            </p>
          </section>

          <div className="pt-2">
            <Link
              href="/inicio"
              className="inline-flex min-h-11 items-center rounded-xl bg-[#e8f4ff] px-4 py-2 text-sm font-bold text-[#0066e6] transition hover:bg-[#d6ebff]"
            >
              ← Voltar ao aplicativo
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
