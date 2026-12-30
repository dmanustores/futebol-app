import Link from "next/link";
import {
  CANAL_PRIVACIDADE_TELEFONE,
  CANAL_PRIVACIDADE_WHATSAPP_URL,
  CONTROLADOR_LGPD,
  VERSAO_TERMO_LGPD,
} from "@/src/domain/lgpd";

export default function TermosPage() {
  return (
    <main className="min-h-[100dvh] bg-gradient-to-b from-[#021849] via-[#06204f] to-[#0a2a6b] px-4 py-10 text-white">
      <div className="mx-auto max-w-2xl overflow-hidden rounded-3xl border border-white/10 bg-white/[0.04] shadow-[0_24px_64px_rgba(0,0,0,0.45)]">
        <div className="border-b border-white/10 bg-white/[0.03] p-6 text-white">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#38c6ff]">
              Peneira FC · Política curta e transparente
            </p>
            <span className="rounded-full border border-[#38c6ff]/40 bg-[#0066e6]/25 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#c5e8ff]">
              Versão {VERSAO_TERMO_LGPD}
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-white">
            Termos de Uso e Política de Privacidade (LGPD)
          </h1>
        </div>

        <div className="space-y-5 p-6">
          <section className="space-y-1.5 text-sm leading-relaxed text-[#c5d5e9]">
            <h2 className="font-bold text-white">
              1. Controlador e Canal de Privacidade (ATPP)
            </h2>
            <p>
              O tratamento de dados no aplicativo é controlado por{" "}
              <strong className="text-white">
                {CONTROLADOR_LGPD}
              </strong>
              , enquadrado preliminarmente como Agente de Tratamento de Pequeno
              Porte (Resolução CD/ANPD nº 2/2022). Para dúvidas, solicitações ou
              exercício de direitos previstos na Lei nº 13.709/2018 (LGPD),
              utilize o nosso canal dedicado de privacidade pelo WhatsApp{" "}
              <a
                href={CANAL_PRIVACIDADE_WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#38c6ff] underline hover:text-white"
              >
                {CANAL_PRIVACIDADE_TELEFONE}
              </a>
              .
            </p>
          </section>

          <section className="space-y-1.5 text-sm leading-relaxed text-[#c5d5e9]">
            <h2 className="font-bold text-white">
              2. Dados coletados e finalidades
            </h2>
            <p>
              Coletamos apenas o necessário para organizar os jogos semanais:
              nome completo, apelido, telefone (WhatsApp), posição (linha ou
              goleiro), e-mail opcional, vínculo opcional de login via Google
              (quando escolhido pelo jogador), inscrições, registros de pagamento
              e mensalidades (incluindo nome do pagador extraído do comprovante Pix para
              conferência do ADM), créditos de partida e presença. Quando você
              envia um relato em &ldquo;Ajuda e sugestões&rdquo;, também
              registramos o tipo, a mensagem e um print opcional (JPG ou PNG)
              junto ao contexto técnico (caminho da tela, últimas telas visitadas
              no app, tamanho de tela, modo PWA/navegador e identificador do
              navegador), bem como registros automáticos no Radar de Erros para
              corrigir falhas técnicas. No recurso opcional &ldquo;Gol por
              voz&rdquo; (Plano Pro), o reconhecimento de fala ocorre
              diretamente no navegador, sem gravação de áudio nos servidores do
              aplicativo.
            </p>
          </section>

          <section className="space-y-1.5 text-sm leading-relaxed text-[#c5d5e9]">
            <h2 className="font-bold text-white">
              3. Compartilhamento, IA e transferência internacional
            </h2>
            <p>
              Para operar o aplicativo, utilizamos operadores de infraestrutura
              em nuvem: <strong>Supabase</strong> (banco de dados e
              armazenamento privado), <strong>Vercel</strong> (hospedagem da
              aplicação web) e hospedagem do serviço de{" "}
              <strong>Bot WhatsApp</strong> (quando ativado pelo ADM do grupo
              para publicar listas, times e lembretes no grupo do WhatsApp).
              Para validação antifraude de comprovantes Pix enviados pelo jogador
              e resumo curto de relatos técnicos (&gt; 90 caracteres), os arquivos
              ou textos podem ser processados por APIs de inteligência artificial (
              <strong>Google Gemini</strong>, <strong>Groq</strong> e{" "}
              <strong>OpenRouter</strong>). Quando o ADM conectar a conta do
              grupo ao <strong>Mercado Pago (Mercado Livre)</strong>, os dados
              necessários à cobrança e confirmação automática do pagamento
              também são processados por esse provedor. Caso opte por entrar com o Google ou
              ativar notificações Web Push, dados mínimos de autenticação ou
              dispositivo trafegam respectivamente pelo{" "}
              <strong>Google OAuth</strong> e pelos serviços Push do seu
              navegador. Parte desses operadores utiliza servidores localizados no
              exterior (como Estados Unidos), caracterizando transferência
              internacional sob salvaguardas contratuais e minimização de dados
              (Arts. 33 a 39 da LGPD).
            </p>
          </section>

          <section className="space-y-1.5 text-sm leading-relaxed text-[#c5d5e9]">
            <h2 className="font-bold text-white">
              4. Segurança, visibilidade e cookies
            </h2>
            <p>
              Seu telefone é visível apenas para ADM, Fiscal e Superadmin do
              grupo. Senhas são armazenadas exclusivamente como hash
              criptográfico (<code>bcrypt</code>) e sessões usam identificadores
              em hash <code>SHA-256</code> com cookies <code>httpOnly</code>{" "}
              estritamente necessários para autenticação e segurança do fluxo
              OAuth — não utilizamos cookies ou rastreadores de publicidade nem
              analytics de terceiros. Acessos administrativos e ações relevantes
              ficam registrados em logs de auditoria.
            </p>
          </section>

          <section className="space-y-1.5 text-sm leading-relaxed text-[#c5d5e9]">
            <h2 className="font-bold text-white">
              5. Comprovantes e retenção automática de dados
            </h2>
            <p>
              Os arquivos de comprovante Pix (imagens/PDF) ficam em
              armazenamento privado e são apagados automaticamente toda
              quarta-feira às 23:59, mantendo apenas o código da transação,
              data/hora e valor para conferência. Tentativas de login são
              removidas em 7 dias; logs operacionais seguem o prazo configurado
              por grupo (padrão de 30 dias, e até 90 dias para registros
              globais). Jogos e registros com mais de 90 dias, bem como relatos
              de feedback e erros já resolvidos (com eventuais prints anexados)
              há mais de 90 dias, são excluídos automaticamente. Estatísticas
              esportivas agregadas por rodada (partidas, gols, assistências,
              vitórias/empates/derrotas e posição em campo) são mantidas sem
              identificação pessoal após exclusão de conta para preservar o
              histórico coletivo do grupo.
            </p>
          </section>

          <section className="space-y-1.5 text-sm leading-relaxed text-[#c5d5e9]">
            <h2 className="font-bold text-white">
              6. Seus direitos (LGPD, Art. 18)
            </h2>
            <p>
              Você pode exercer a qualquer momento os direitos previstos no Art.
              18 da LGPD: confirmação da existência de tratamento, acesso e
              exportação completa dos seus dados em JSON diretamente em{" "}
              <strong className="text-white">
                Perfil → Privacidade e LGPD → Baixar meus dados
              </strong>
              , correção de dados incompletos ou desatualizados, informações
              sobre compartilhamento, revogação de consentimento (inclusive
              desativação de notificações Push e visibilidade no ranking),
              anonimização/exclusão imediata pelo próprio app em Perfil (ou
              pelo canal de atendimento) e petição à ANPD. As solicitações por
              atendimento humano seguem os prazos aplicáveis ao regime ATPP
              (Resolução CD/ANPD nº 2/2022).
            </p>
          </section>

          <section className="space-y-1.5 text-sm leading-relaxed text-[#c5d5e9]">
            <h2 className="font-bold text-white">
              7. Público e faixa etária
            </h2>
            <p>
              O Peneira FC é voltado para adultos (maiores de 18 anos) na
              organização de partidas amadoras entre conhecidos. A eventual
              participação de adolescentes entre 14 e 17 anos ocorre somente sob
              ciência e supervisão direta de um responsável legal participante
              do mesmo grupo presencial.
            </p>
          </section>

          <hr className="border-white/10" />

          <section className="space-y-1.5 text-sm leading-relaxed text-[#c5d5e9]">
            <h2 className="font-bold text-white">
              8. Objeto, Licença de Uso e Propriedade Intelectual
            </h2>
            <p>
              O Peneira FC concede ao usuário licença pessoal, limitada, não
              exclusiva, revogável e intransferível para utilizar a plataforma
              web/PWA e suas integrações na organização de grupos esportivos. O
              código-fonte, marca, identidade visual, algoritmos de sorteio e
              fluxos do aplicativo pertencem ao controlador{" "}
              <strong className="text-white">
                {CONTROLADOR_LGPD}
              </strong>
              , sendo vedada a cópia, engenharia reversa, automação abusiva ou
              exploração comercial não autorizada.
            </p>
          </section>

          <section className="space-y-1.5 text-sm leading-relaxed text-[#c5d5e9]">
            <h2 className="font-bold text-white">
              9. Regras de Conduta, Suspensão e Responsabilidades
            </h2>
            <p>
              O usuário compromete-se a fornecer informações verdadeiras e a não
              enviar comprovantes Pix adulterados, duplicados ou conteúdo ilícito.
              O descumprimento destas regras, tentativas de fraude financeira,
              ataques à infraestrutura ou uso abusivo do Bot WhatsApp podem
              resultar em suspensão ou bloqueio imediato da conta. O Peneira FC
              atua exclusivamente como ferramenta digital de apoio à organização:
              não se responsabiliza pela realização presencial das partidas,
              condições do local, eventuais lesões esportivas nem pelo repasse
              financeiro realizado diretamente entre jogadores e administradores
              de cada grupo.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[#c5d5e9]">
            <h2 className="font-bold text-white">
              10. Planos, Assinaturas, Pagamento, Cancelamento e Reembolso (CDC)
            </h2>
            <p>
              A assinatura do Peneira FC é vinculada ao{" "}
              <strong className="text-white">grupo (racha)</strong> — e não ao
              CPF individual de cada jogador —, sendo contratada pelo
              administrador (ADM) responsável. Novos grupos contam com{" "}
              <strong className="text-white">
                15 (quinze) dias corridos de Trial gratuito
              </strong>{" "}
              com acesso aos recursos do plano <strong>PRO</strong>, sem
              cobrança automática ao término do período experimental.
            </p>
            <p>
              Após o Trial, o grupo pode optar por um dos planos mensais
              pré-pagos (ciclo de <strong className="text-white">30 dias corridos</strong>{" "}
              a partir da confirmação do pagamento via Pix pelo Mercado Pago):{" "}
              <strong className="text-white">Basic (R$ 19,90/mês)</strong>,
              voltado à organização essencial da pelada (listas ilimitadas, até
              5 convidados, até 3 times, 2 sorteios automáticos com ajuste
              manual, financeiro com validação local, placar ao vivo do dia e 1
              ADM), ou{" "}
              <strong className="text-white">PRO (R$ 39,90/mês)</strong>, que
              agrega todos os recursos da plataforma (4 times, sorteio e
              montagem manual completos, Caixa Mensal, Mensalistas, Pix
              Automático via Mercado Pago, validação de comprovantes por IA,
              Bot WhatsApp com modo boleiro e frases personalizadas, Gol por
              voz, Histórico, Ranking, Carta do Jogador, múltiplos ADMs e Logs).
            </p>
            <p>
              <strong className="text-white">Vencimento e carência:</strong>{" "}
              após o vencimento do Trial ou do ciclo pago, o grupo conta com{" "}
              <strong className="text-white">
                3 (três) dias corridos de tolerância
              </strong>{" "}
              com aviso no aplicativo. Após esse prazo sem renovação, a
              abertura e as inscrições em novas listas ficam bloqueadas até a
              regularização do pagamento, permanecendo todos os dados e
              históricos preservados conforme estes Termos.
            </p>
            <p>
              <strong className="text-white">
                Cancelamento, arrependimento e troca de plano:
              </strong>{" "}
              não há fidelidade nem multa de cancelamento. O contratante pode
              exercer o direito de arrependimento com{" "}
              <strong className="text-white">reembolso integral</strong> em até{" "}
              <strong className="text-white">7 (sete) dias corridos</strong> a
              contar do pagamento da contratação inicial (Art. 49 do Código de
              Defesa do Consumidor) pelo canal oficial de atendimento{" "}
              <a
                href={CANAL_PRIVACIDADE_WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#38c6ff] underline hover:text-white"
              >
                {CANAL_PRIVACIDADE_TELEFONE}
              </a>
              . Após 7 dias, o cancelamento interrompe apenas a renovação futura,
              mantendo o plano ativo até o término dos 30 dias já pagos, sem
              reembolso proporcional de dias não utilizados. Em caso de{" "}
              <em>upgrade</em> (Basic → PRO), a liberação ocorre após a
              confirmação do pagamento; em caso de <em>downgrade</em> (PRO →
              Basic), os dados históricos permanecem salvos no sistema, ficando
              restritos apenas à visualização/uso do plano contratado.
            </p>
          </section>

          <section className="space-y-1.5 text-sm leading-relaxed text-[#c5d5e9]">
            <h2 className="font-bold text-white">
              11. Disponibilidade, Alterações e Foro
            </h2>
            <p>
              Empregamos boas práticas de segurança e disponibilidade, mas
              serviços de infraestrutura em nuvem e mensageria (como WhatsApp e
              APIs de terceiros) podem sofrer instabilidades alheias ao nosso
              controle. Estes Termos podem ser atualizados periodicamente com
              indicação de nova versão no aplicativo. Aplica-se a legislação
              brasileira, ficando eleito o foro do domicílio do usuário nas
              relações protegidas pelo Código de Defesa do Consumidor.
            </p>
          </section>

          <div className="pt-2">
            <Link
              href="/inicio"
              className="inline-flex min-h-11 items-center rounded-xl bg-[#0066e6] px-4 py-2 text-sm font-bold text-white shadow-[0_8px_24px_rgba(0,102,230,0.35)] transition hover:bg-[#0052bd]"
            >
              ← Voltar ao aplicativo
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
