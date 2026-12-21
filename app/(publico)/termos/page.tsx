import Link from "next/link";
import {
  CANAL_PRIVACIDADE_TELEFONE,
  CANAL_PRIVACIDADE_WHATSAPP_URL,
  CONTROLADOR_LGPD,
  VERSAO_TERMO_LGPD,
} from "@/src/domain/lgpd";

export default function TermosPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <div className="overflow-hidden rounded-2xl border border-[#e2e8f0] bg-white shadow-sm dark:border-[#1e3a6e] dark:bg-[#0d1e3d]">
        <div className="bg-gradient-to-br from-[#021849] via-[#06204f] to-[#0a2a6b] p-6 text-white">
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
          <section className="space-y-1.5 text-sm text-[#5a6270] dark:text-[#9fb3d1]">
            <h2 className="font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
              1. Controlador e Canal de Privacidade (ATPP)
            </h2>
            <p>
              O tratamento de dados no aplicativo é controlado por{" "}
              <strong className="text-[#1a1a2e] dark:text-[#f1f5f9]">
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
                className="font-semibold text-[#0066e6] underline hover:text-[#0052bd] dark:text-[#38c6ff]"
              >
                {CANAL_PRIVACIDADE_TELEFONE}
              </a>
              .
            </p>
          </section>

          <section className="space-y-1.5 text-sm text-[#5a6270] dark:text-[#9fb3d1]">
            <h2 className="font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
              2. Dados coletados e finalidades
            </h2>
            <p>
              Coletamos apenas o necessário para organizar os jogos semanais:
              nome completo, apelido, telefone (WhatsApp), posição (linha ou
              goleiro), e-mail opcional, vínculo opcional de login via Google
              (quando escolhido pelo jogador), inscrições, registros de pagamento
              (incluindo nome do pagador extraído do comprovante Pix para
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

          <section className="space-y-1.5 text-sm text-[#5a6270] dark:text-[#9fb3d1]">
            <h2 className="font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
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
              <strong>OpenRouter</strong>). Caso opte por entrar com o Google ou
              ativar notificações Web Push, dados mínimos de autenticação ou
              dispositivo trafegam respectivamente pelo{" "}
              <strong>Google OAuth</strong> e pelos serviços Push do seu
              navegador. Parte desses operadores utiliza servidores localizados no
              exterior (como Estados Unidos), caracterizando transferência
              internacional sob salvaguardas contratuais e minimização de dados
              (Arts. 33 a 39 da LGPD).
            </p>
          </section>

          <section className="space-y-1.5 text-sm text-[#5a6270] dark:text-[#9fb3d1]">
            <h2 className="font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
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

          <section className="space-y-1.5 text-sm text-[#5a6270] dark:text-[#9fb3d1]">
            <h2 className="font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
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

          <section className="space-y-1.5 text-sm text-[#5a6270] dark:text-[#9fb3d1]">
            <h2 className="font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
              6. Seus direitos (LGPD, Art. 18)
            </h2>
            <p>
              Você pode exercer a qualquer momento os direitos previstos no Art.
              18 da LGPD: confirmação da existência de tratamento, acesso e
              exportação completa dos seus dados em JSON diretamente em{" "}
              <strong className="text-[#1a1a2e] dark:text-[#f1f5f9]">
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

          <section className="space-y-1.5 text-sm text-[#5a6270] dark:text-[#9fb3d1]">
            <h2 className="font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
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

          <hr className="border-[#e2e8f0] dark:border-[#1e3a6e]" />

          <section className="space-y-1.5 text-sm text-[#5a6270] dark:text-[#9fb3d1]">
            <h2 className="font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
              8. Objeto, Licença de Uso e Propriedade Intelectual
            </h2>
            <p>
              O Peneira FC concede ao usuário licença pessoal, limitada, não
              exclusiva, revogável e intransferível para utilizar a plataforma
              web/PWA e suas integrações na organização de grupos esportivos. O
              código-fonte, marca, identidade visual, algoritmos de sorteio e
              fluxos do aplicativo pertencem ao controlador{" "}
              <strong className="text-[#1a1a2e] dark:text-[#f1f5f9]">
                {CONTROLADOR_LGPD}
              </strong>
              , sendo vedada a cópia, engenharia reversa, automação abusiva ou
              exploração comercial não autorizada.
            </p>
          </section>

          <section className="space-y-1.5 text-sm text-[#5a6270] dark:text-[#9fb3d1]">
            <h2 className="font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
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

          <section className="space-y-1.5 text-sm text-[#5a6270] dark:text-[#9fb3d1]">
            <h2 className="font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
              10. Planos, Assinaturas, Cancelamento e Reembolso (CDC)
            </h2>
            <p>
              O aplicativo oferece o plano gratuito (<strong>Free</strong>) e
              planos com recursos avançados (<strong>Basic</strong> e{" "}
              <strong>Pro</strong>, como Bot WhatsApp, frases personalizadas e
              Gol por voz). Sempre que houver contratação de plano pago, o valor,
              a periodicidade, os recursos incluídos e a forma de cobrança serão
              informados previamente de forma clara antes da confirmação. O
              assinante poderá cancelar a renovação a qualquer momento sem multa
              e exercer o direito de arrependimento com reembolso integral em até{" "}
              <strong>7 (sete) dias corridos</strong> após a contratação
              inicial (Art. 49 do Código de Defesa do Consumidor) pelo canal de
              atendimento{" "}
              <a
                href={CANAL_PRIVACIDADE_WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#0066e6] underline hover:text-[#0052bd] dark:text-[#38c6ff]"
              >
                {CANAL_PRIVACIDADE_TELEFONE}
              </a>
              .
            </p>
          </section>

          <section className="space-y-1.5 text-sm text-[#5a6270] dark:text-[#9fb3d1]">
            <h2 className="font-bold text-[#1a1a2e] dark:text-[#f1f5f9]">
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
              className="inline-flex min-h-11 items-center rounded-xl bg-[#e8f4ff] px-4 py-2 text-sm font-bold text-[#0066e6] transition hover:bg-[#d6ebff] dark:bg-[#0066e6]/20 dark:text-[#38c6ff] dark:hover:bg-[#0066e6]/30"
            >
              ← Voltar ao aplicativo
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
