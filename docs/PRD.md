# PRD v1.1: Sistema de Lista e Sorteio de Futebol

Status: aprovado. Este é o documento único de referência do projeto e substitui as versões anteriores.

## Estado atual do projeto

- O projeto Next.js já existe. Foi criado com create-next-app: TypeScript, ESLint, Tailwind CSS, App Router e pasta `app/` na raiz (sem `src/app`). Não recriar o projeto.
- Repositório: github.com/dmanustores/futebol-app (privado, branch `main`).
- Hospedagem: Vercel, com deploy automático a cada push na branch `main`.
- Endereço de produção: https://futebol-app-kappa.vercel.app
- Antes de escrever código, ler e seguir o arquivo `AGENTS.md` na raiz do projeto.
- A implementação segue as etapas da seção 18, uma de cada vez.
- Quando um caso não estiver descrito neste documento, não inventar regra. Perguntar antes de implementar.

---

## 0. Decisões fechadas

| Tema | Decisão |
|---|---|
| Jogo | Toda segunda às 19:00 (dia e hora configuráveis pelo ADM). |
| Abertura da lista | Sexta às 10:00, configurável pelo ADM. Fiscal ou ADM pode liberar antes. |
| Vagas | 15 titulares e 5 suplentes. A lista fecha com 20 inscritos. |
| Suplentes | Por ordem de inscrição. Promoção automática e imediata quando um titular sai. |
| Prazo de pagamento | Segunda às 16:00. O jogador pode pagar antes, desde a inscrição. |
| Pix | Exige comprovante (imagem ou PDF) e código da transação, com data e hora. |
| Pagamento no local | Dinheiro ou cartão. Aparece como "pagamento no local", sem ação do ADM. |
| Valor | R$ 13,00 por jogo, ajustável pelo ADM (vale a partir do jogo seguinte). |
| Cancelamento | Pelo próprio jogador até segunda às 16:00. Depois, só o ADM. |
| Estorno | Pagamento antecipado com motivo comprovado: o ADM registra o estorno. O sistema não transfere dinheiro. |
| Não pagos | Lista separada, visível para todos. |
| Sorteio | Liberado na segunda às 16:30, com 15 titulares, todos pagos ou com pagamento no local. |
| Times | 3 times de 5 jogadores: 1 goleiro e 4 de linha. |
| Goleiros | Sorteio automático só com exatamente 3 goleiros. Com mais ou com menos, fiscal ou ADM define os goleiros e monta os times manualmente. |
| Estrelas | De 1 a 5, inteiras. Só o ADM edita. Goleiro não precisa de estrelas. |
| Repetição | O sistema mostra o percentual de repetição dos times em relação à semana anterior e alerta. |
| Cadastro | Por link de convite, com aprovação do ADM. Sem PIN. Telefone (WhatsApp) obrigatório e único. E-mail opcional. |
| Senha esquecida | ADM ou superadmin gera uma senha temporária. |
| Níveis de acesso | Superadmin (criador do sistema, acesso total), ADM, Fiscal (papel que um jogador pode assumir) e Jogador. |
| Presença | Marcada por ADM ou fiscal depois do jogo. |
| Advertência | Quem marcou pagamento no local e faltou entra, no jogo seguinte, só como suplente e no fim da fila. |
| Comprovantes | Arquivos apagados na quinta-feira. Os dados em texto e o log permanecem. |
| Histórico | Jogos guardados por 3 meses. |
| Notificações | Mural e push no app, e botão "Enviar no WhatsApp" com texto pronto. |
| Plataforma | PWA pelo navegador, sem loja de aplicativos. Vercel e Supabase, em planos gratuitos. |
| Multi-grupo | Cada grupo tem dados separados. Outro grupo pode usar o mesmo sistema. |

---

## 1. Visão e escopo

- Sistema web responsivo (PWA) para organizar a lista semanal de futebol de um grupo de WhatsApp: inscrição, suplentes, pagamento, sorteio equilibrado de 3 times e avisos.
- O layout principal é o de celular. A versão para computador também deve ser completa.
- Multi-grupo desde o início: todo registro pertence a um `grupo_id`.
- Fuso horário: America/Sao_Paulo. As datas são gravadas em UTC.
- Custo zero: Vercel Hobby, Supabase Free, cron-job.org e Web Push.

---

## 2. Stack

| Parte | Escolha |
|---|---|
| Framework | Next.js (versão já instalada no projeto), com App Router e TypeScript |
| Interface | Tailwind CSS e componentes simples |
| Validação | Zod em todas as rotas de API |
| Banco | Supabase (PostgreSQL) |
| Arquivos | Supabase Storage, em bucket privado, com URLs assinadas |
| Autenticação | Própria: telefone e senha (hash com argon2 ou bcrypt), sessão em cookie httpOnly |
| PWA | Manifest e service worker (Serwist ou alternativa compatível com a versão do Next.js) |
| Push | Web Push com chaves VAPID |
| Horários | Função `tick` idempotente, chamada por cron externo (cron-job.org) a cada 5 minutos |

Regras de segurança:

- A chave `service_role` do Supabase fica somente no servidor. Ela nunca usa o prefixo `NEXT_PUBLIC_` e nunca aparece em componente de cliente.
- Todas as tabelas têm RLS ativo, sem políticas públicas. O acesso ao banco é feito apenas pelo servidor.
- Toda permissão é verificada na API, nunca só na tela.
- Os logs são somente de inserção. A aplicação não edita nem apaga logs.
- O arquivo `.env.local` nunca vai para o repositório.

Limites dos planos gratuitos:

- Vercel Hobby: o cron nativo roda só uma vez por dia. Por isso o cron é externo.
- Supabase Free: 500 MB de banco e 1 GB de arquivos. O projeto pausa depois de 7 dias sem uso, e o cron externo evita essa pausa.

---

## 3. Papéis e permissões

Um membro pode acumular papéis. Exemplo: jogador e fiscal.

| Ação | Jogador | Fiscal | ADM | Superadmin |
|---|---|---|---|---|
| Ver lista, status de pagamento e não pagos | Sim | Sim | Sim | Sim |
| Inscrever-se e cancelar a própria inscrição (até segunda 16:00) | Sim | Sim | Sim | Sim |
| Trocar a própria posição (antes de se inscrever no jogo) | Sim | Sim | Sim | Sim |
| Escolher forma de pagamento e enviar comprovante | Sim | Sim | Sim | Sim |
| Liberar a lista | Não | Sim | Sim | Sim |
| Sortear, montar e ajustar times, confirmar sorteio | Não | Sim | Sim | Sim |
| Definir goleiros quando não houver exatamente 3 | Não | Sim | Sim | Sim |
| Ver estrelas (para montar os times) | Não | Sim | Sim | Sim |
| Ver logs | Não | Sim | Sim | Sim |
| Marcar presença e falta | Não | Sim | Sim | Sim |
| Editar estrelas | Não | Não | Sim | Sim |
| Aprovar cadastros e definir papéis | Não | Não | Sim | Sim |
| Alterar configurações (dias, horários, valor, limites) | Não | Não | Sim | Sim |
| Remover a inscrição de outra pessoa | Não | Não | Sim | Sim |
| Registrar estorno, contestar comprovante, aplicar e revogar advertência | Não | Não | Sim | Sim |
| Gerar senha temporária | Não | Não | Sim (do grupo) | Sim (todos) |
| Criar grupos e acessar dados de todos os grupos | Não | Não | Não | Sim |

Observações:

- Fiscal é um papel que o ADM atribui a um jogador. O ADM tem todas as permissões do fiscal.
- O superadmin é o criador do sistema. Tem acesso total a todos os grupos, e seus acessos ficam registrados no log. O primeiro superadmin é criado por script (seed), fora da interface.
- Ninguém marca um Pix como pago manualmente. O Pix só fica como pago com o comprovante enviado pelo próprio jogador.
- O ADM não edita os dados de cadastro de outras pessoas (nome, telefone, apelido). Ele edita apenas estrelas e papéis.

---

## 4. Calendário semanal

### 4.1 Eventos

Padrão do grupo atual. Todos os dias e horários são configuráveis pelo ADM.

| Momento | O que acontece |
|---|---|
| Sexta 10:00 | A lista abre (ou antes, se fiscal ou ADM liberar) |
| Sexta a segunda | Inscrições: posições 1 a 15 são titulares, 16 a 20 são suplentes, por ordem |
| 20 inscritos | A lista fecha |
| Até segunda 16:00 | Pagamento por Pix com comprovante, ou marcação de pagamento no local. Cancelamento pelo próprio jogador |
| Segunda 15:00 | Lembrete de pagamento |
| Segunda 16:00 | Titulares com Pix sem comprovante são removidos e vão para "Não pagos". Os suplentes sobem, na ordem |
| Depois das 16:00 | Suplente promovido tem 10 minutos para pagar |
| Segunda 16:20 | Última promoção possível |
| Segunda 16:30 | Sorteio liberado |
| Segunda 19:00 | Jogo |
| Até quarta 23:59 | ADM ou fiscal marca presença e falta |
| Quinta 00:00 | Os arquivos de comprovante são apagados |
| Sexta 10:00 | Nova rodada |

### 4.2 Regras de promoção de suplentes

- O suplente só precisa pagar depois de ser promovido a titular.
- Promoção antes de segunda às 16:00 (por cancelamento ou remoção): o promovido tem até segunda às 16:00 para pagar, como os demais titulares.
- Promoção a partir de segunda às 16:00: o promovido tem 10 minutos para pagar. Se não pagar, vai para "Não pagos" e o próximo suplente sobe.
- A última promoção acontece até as 16:20. Depois disso, nenhum suplente sobe automaticamente.
- O suplente que escolheu pagamento no local (dinheiro ou cartão) fica confirmado assim que é promovido. O promovido depois das 16:00 também pode trocar para pagamento no local dentro dos 10 minutos.

### 4.3 Automação de horários (tick)

- A função `tick` executa as ações vencidas: abrir a lista, enviar lembrete, remover não pagos, promover suplentes, liberar o sorteio, apagar comprovantes e aplicar a retenção de dados.
- Todas as ações são idempotentes: executar duas vezes não gera efeito duplicado.
- O cron externo (cron-job.org) chama `GET /api/tick` a cada 5 minutos, com o header `Authorization: Bearer <CRON_SECRET>`. Isso também mantém o Supabase ativo.
- As rotas do jogo (lista, inscrição, pagamento, sorteio) também chamam o `tick` antes de responder, para o estado ficar correto entre duas execuções do cron.
- Toda rota valida prazos pelo horário do servidor. Nenhuma regra depende do relógio do aparelho do usuário.

---

## 5. Inscrição e suplentes

### 5.1 Inscrição

- Cada membro tem no máximo uma inscrição ativa por jogo.
- Ao se inscrever, o jogador escolhe a forma de pagamento: Pix, dinheiro ou cartão.
- As 15 primeiras inscrições são titulares. Da 16 à 20, suplentes. Com 20 inscrições ativas, a inscrição é recusada.
- A inscrição roda em uma transação com trava na linha do jogo (`SELECT ... FOR UPDATE`), para que duas pessoas disputando a última vaga não ultrapassem o limite.
- Posição (Linha ou Goleiro): o jogador pode trocar no perfil enquanto não tiver inscrição ativa. Ao se inscrever, a posição é copiada para a inscrição e fica travada até o fim do jogo.

### 5.2 Suplentes

- A fila segue a ordem de inscrição.
- A promoção é automática, na ordem, sempre que um titular sai.
- Membro com advertência ativa entra sempre como suplente, no fim da fila (atrás dos suplentes sem advertência).

### 5.3 Advertência

- É gerada quando alguém marcou pagamento no local e foi marcado com falta.
- Vale para o próximo jogo em que a pessoa se inscrever. Depois disso, é encerrada automaticamente.
- O ADM pode revogar a advertência, com registro no log.

---

## 6. Pagamento

### 6.1 Situações

| Situação | Cor na lista | Texto visível para todos |
|---|---|---|
| Pix sem comprovante | Amarelo | "Pendente, sem comprovante" (será removido às 16:00) |
| Pix com comprovante | Verde | "Pago (Pix)" |
| Dinheiro ou cartão | Azul | "Pagamento no local: dinheiro" ou "Pagamento no local: cartão" |
| Removido por não pagamento | Vermelho | Fica na seção "Não pagos", com o motivo |

### 6.2 Regras

- Pix: o jogador envia o comprovante (imagem ou PDF) e informa o código da transação, com data e hora. Ao enviar, o pagamento fica como pago, sem aprovação do ADM.
- Pagamento no local: não tem comprovante e não depende de ação do ADM. Permanece com esse status até o jogo.
- O pagamento pode ser feito antes de segunda (pagamento antecipado). O limite é segunda às 16:00.
- A forma de pagamento pode ser trocada até o prazo de pagamento da própria inscrição. Cada troca vai para o log.
- O ADM pode contestar um comprovante. A contestação aparece para o jogador e fica no log. O jogador pode enviar um novo comprovante.
- O valor padrão é R$ 13,00. A alteração feita pelo ADM vale a partir do jogo seguinte e fica no log.

### 6.3 Histórico financeiro

- Cada pagamento guarda: valor, forma, código da transação, data e hora do Pix, quem enviou, status e estorno (se houver).
- Relatório simples por jogo: total arrecadado, pendências e estornos.

---

## 7. Cancelamento e estorno

- Cancelamento pelo jogador: até segunda às 16:00. Ao cancelar, o primeiro suplente sobe, conforme a seção 4.2.
- Depois das 16:00, só o ADM remove alguém da lista. A remoção dispara a promoção de suplente, se ainda estiver dentro do horário de promoção.
- Estorno: quando há pagamento antecipado e desistência com motivo comprovado, o ADM registra o motivo e o valor. O sistema apenas marca no histórico e não faz transferência.

---

## 8. Presença e advertência

- Depois do jogo, ADM ou fiscal marca "presente" ou "falta" para cada titular. Prazo: quarta às 23:59.
- Falta de quem marcou pagamento no local gera advertência automática (seção 5.3).
- Falta de quem pagou por Pix não gera advertência automática. O ADM pode aplicar manualmente, com motivo.

---

## 9. Sorteio

### 9.1 Pré-requisitos (bloqueiam o sorteio)

- Horário igual ou posterior a segunda às 16:30 (configurável).
- 15 titulares ativos. Com menos de 15, o sorteio fica bloqueado (ver seção 22, ponto 1).
- Todos os titulares com Pix pago ou com pagamento no local.

### 9.2 Formato

- 3 times (A, B e C), cada um com 5 jogadores: 1 goleiro e 4 de linha.
- Só entram no sorteio os titulares ativos.

### 9.3 Regras duras (bloqueiam a confirmação)

- R1. Exatamente 1 goleiro por time.
- R2. Nenhum jogador em mais de um time.
- R3. Cada time com exatamente 5 jogadores.
- R4. Nenhum time com 2 jogadores de linha de 5 estrelas. Se houver mais de 3 jogadores de linha com 5 estrelas, a regra passa a ser distribuí-los igualmente entre os times (diferença máxima de 1).

### 9.4 Regras de equilíbrio (penalizam, mas não bloqueiam)

| Código | Situação penalizada | Peso |
|---|---|---|
| E1 | Time com um jogador de 5 estrelas e dois de 4 estrelas | Alto |
| E2 | Time com dois jogadores de 4 estrelas | Médio |
| E3 | Nível de estrelas mal distribuído: um time com 2 ou mais jogadores de um nível enquanto outro time não tem nenhum desse nível | Médio |
| E4 | Diferença entre a soma de estrelas do time mais forte e a do mais fraco acima da tolerância (padrão: 2) | Alto |
| E5 | Índice de repetição acima do limite (seção 10) | Baixo a médio |

- O ideal é cada time ter um jogador de cada nível de estrelas, na medida do possível.
- Os pesos e a tolerância são configuráveis.
- A soma de estrelas considera apenas quem está alocado na linha. Goleiro não entra na soma.

### 9.5 Goleiros

| Situação entre os titulares | Comportamento |
|---|---|
| Exatamente 3 goleiros | Sorteio automático disponível |
| 0, 1 ou 2 goleiros | Automático bloqueado. Fiscal ou ADM escolhe jogadores de linha para completar os goleiros e monta os times manualmente |
| 4 ou mais goleiros | Automático bloqueado. Fiscal ou ADM escolhe os 3 goleiros e monta os times manualmente. Os excedentes jogam na linha |

- Quem joga na linha precisa ter estrelas cadastradas pelo ADM. Isso vale também para o goleiro excedente.
- Toda definição de goleiro fica no log, com quem definiu.

### 9.6 Sorteio automático

1. Validar os pré-requisitos (9.1) e a existência de exatamente 3 goleiros titulares.
2. Colocar 1 goleiro em cada time, em ordem aleatória.
3. Ordenar os 12 jogadores de linha por estrelas (ordem aleatória entre os de mesma estrela) e distribuir em "snake draft": A, B, C, C, B, A, e assim por diante.
4. Gerar 500 variações a partir dessa base, com trocas aleatórias de jogadores de linha entre os times. Descartar as que violam as regras duras.
5. Calcular a penalidade de cada variação (E1 a E5).
6. Escolher aleatoriamente uma entre as 10 de menor penalidade. Assim o sorteio continua aleatório, mas equilibrado.
7. Mostrar o resultado como rascunho, com a soma de estrelas por time, os níveis presentes e o índice de repetição.
8. Fiscal ou ADM escolhe: sortear de novo, editar ou confirmar.

### 9.7 Montagem manual

- Fiscal ou ADM move os jogadores entre os times (toque no celular, arrastar e soltar no computador).
- A validação é feita ao vivo:
  - regras duras aparecem em vermelho e bloqueiam a confirmação;
  - penalidades aparecem em amarelo, com explicação;
  - o índice de repetição é atualizado a cada mudança.
- Quando o jogador é alocado em um time, ele aparece riscado na lista de titulares. Nada é apagado.
- Mover um jogador de um time para outro não duplica: ele sai de um e entra no outro. A mudança fica no log.

### 9.8 Confirmação

- Só é possível confirmar com todas as regras duras atendidas.
- Se houver alerta vermelho de repetição (seção 10), o sistema exige uma justificativa.
- Depois de confirmado, qualquer alteração é registrada no log, com o estado anterior e o novo.

### 9.9 Sorteio desatualizado

- Se um titular entrar ou sair depois da confirmação, o sorteio passa para o status "desatualizado".
- Fiscal e ADM são avisados e precisam sortear de novo ou ajustar.

---

## 10. Índice de repetição

### 10.1 Como é calculado

- Compara o sorteio atual com o último sorteio confirmado do jogo anterior.
- Pares de referência: duplas de jogadores que ficaram no mesmo time no jogo anterior e que estão, os dois, no sorteio atual.
- Índice = (pares de referência que estão juntos de novo) dividido por (total de pares de referência), vezes 100.
- O nome do time (A, B ou C) não importa. Só importa quem ficou junto.
- Sem sorteio anterior ou sem pares de referência, o índice é 0 e não há alerta.
- Referência: em um sorteio totalmente aleatório, cerca de 29% dos pares se repetem por acaso. Valores como 85% indicam repetição real.

### 10.2 Alertas (limite padrão de 60%, configurável pelo ADM)

| Situação | Alerta |
|---|---|
| Índice maior ou igual ao limite em relação à semana anterior | Amarelo: "Times X% iguais aos da semana passada" |
| Índice maior ou igual ao limite em relação à semana anterior e também em relação à retrasada | Vermelho: "Times repetidos em relação às duas últimas semanas". Exige justificativa para confirmar |

### 10.3 Uso

- Sorteio automático: o índice entra como a penalidade E5, para evitar repetição quando possível.
- Montagem manual: o índice aparece ao vivo e gera o alerta. Não bloqueia, mas o alerta vermelho exige justificativa.
- O índice e a justificativa ficam gravados no sorteio e no log.

---

## 11. Cadastro e login

### 11.1 Cadastro (com aprovação do ADM, sem PIN)

- O acesso ao cadastro é pelo link de convite do grupo (o ADM gera o código).
- Campos: nome, telefone (WhatsApp, obrigatório e único no sistema), apelido, posição (Linha ou Goleiro), senha e e-mail (opcional).
- Depois do envio, o cadastro fica pendente. O ADM do grupo (ou o superadmin) aprova ou recusa.
- Depois de aprovado, o membro passa a acessar o grupo.
- O ADM é avisado de cada cadastro pendente pelo mural e por push.
- Quem já tem conta pode pedir entrada em outro grupo pelo link de convite desse grupo, sem criar outra conta.

### 11.2 Login

- A primeira tela do sistema é o login, com telefone e senha.
- A sessão fica em cookie httpOnly, com validade de 30 dias.
- 5 erros em 15 minutos bloqueiam novas tentativas por 15 minutos.

### 11.3 Senha esquecida

- O jogador pede ao ADM ou ao superadmin.
- O responsável gera uma senha temporária, que obriga a troca no próximo login.
- A ação fica registrada no log.

### 11.4 Estrelas e posição

- Estrelas: só o ADM edita. O fiscal vê para montar os times. O jogador não vê as estrelas de ninguém.
- Posição: o próprio jogador edita, até se inscrever no jogo (seção 5.1).

---

## 12. Comprovantes e LGPD

### 12.1 Upload

- Formatos aceitos: JPG, PNG e PDF.
- As imagens são redimensionadas e comprimidas no navegador antes do envio (máximo de 1280 px, qualidade de 70%). Limite de 2 MB por arquivo.
- Os arquivos ficam em bucket privado. A visualização usa URL assinada com validade de 5 minutos.

### 12.2 Dados que permanecem depois que o arquivo é apagado

- Código da transação Pix (obrigatório), data e hora do Pix, valor, forma de pagamento, status, quem enviou, estorno e log.
- Não há OCR. O próprio jogador informa o código, a data e a hora, e isso serve como registro em texto do comprovante.

### 12.3 Limpeza

- Quinta às 00:00 (America/Sao_Paulo): o `tick` apaga os arquivos de comprovante do jogo. O campo `comprovante_path` fica vazio e o log registra a remoção.
- Jogos com mais de 90 dias (inscrições, pagamentos e sorteios) são excluídos por rotina mensal, também executada pelo `tick`.
- Relatos de feedback (`feedbacks`) com status `resolvido` há mais de 90 dias (e eventuais prints no Storage) são excluídos globalmente pelo `tick`.

### 12.4 LGPD

- Termo de consentimento no primeiro acesso, com política de privacidade curta.
- O telefone é visível somente para ADM, fiscal e superadmin.
- As senhas são guardadas apenas como hash.
- Direito de exclusão: ADM ou superadmin remove a conta. Nome e telefone são anonimizados. Valores e datas de pagamento permanecem como registro financeiro, até o prazo de retenção.
- O acesso a dados de outros grupos é exclusivo do superadmin e fica no log.

---

## 13. Notificações

### 13.1 Eventos

| Evento | Quem recebe |
|---|---|
| Lista aberta | Todos do grupo |
| 15 titulares completos | Todos |
| Lista fechada (20 inscritos) | Todos |
| Lembrete de pagamento (segunda 15:00) | Titulares com Pix sem comprovante |
| Suplente promovido (com o prazo de pagamento) | O promovido e o grupo |
| Removido por não pagamento | O removido e o grupo |
| Sorteio liberado | Todos |
| Times confirmados ou alterados | Todos |
| Sorteio desatualizado | Fiscal e ADM |
| Comprovante contestado | O jogador afetado |
| Advertência aplicada | O jogador afetado |
| Cadastro pendente | ADM |

### 13.2 Canais

- No app: mural interno e Web Push (VAPID).
- No WhatsApp: cada evento gera um texto pronto, com o botão "Enviar no WhatsApp" (link `wa.me`). Quem clica escolhe o grupo e envia. Não há envio automático ao grupo.
- No iPhone, o push só funciona depois de instalar o app na tela inicial (iOS 16.4 ou superior). O app mostra essa instrução.

---

## 14. Telas

### 14.1 Celular (layout principal)

A primeira tela é o login. Depois do login, a navegação inferior tem 5 abas:

1. Início: próximo jogo, situação do jogador (titular, suplente ou fora) e contagem regressiva para o prazo de pagamento.
2. Lista: titulares (1 a 15), suplentes (16 a 20) e seção "Não pagos". Cada linha mostra nome, apelido, posição e a cor do pagamento. Titulares já alocados em um time aparecem riscados.
3. Minha inscrição: entrar na lista, cancelar, forma de pagamento e envio do comprovante.
4. Times: resultado do sorteio, com um time por coluna (rolagem horizontal).
5. Perfil: dados, posição, troca de senha e termo.

Menu Gestão (fiscal, ADM e superadmin):

- Liberar lista
- Sorteio (gerar, editar, confirmar)
- Presença
- Logs
- Cadastros pendentes (ADM)
- Membros, estrelas e papéis (ADM)
- Configurações (ADM)

### 14.2 Computador

- Barra lateral no lugar da navegação inferior.
- Lista e times lado a lado na mesma tela.
- Lista em tabela, com filtro por status de pagamento.
- Sorteio com 3 colunas, arrastar e soltar, e painel de validação (regras duras, penalidades e índice de repetição).
- Logs em tabela, com filtros por data, usuário e ação.

### 14.3 Painel do superadmin

- Lista de grupos, com criação e configuração.
- Busca de usuários e geração de senha temporária.
- Acesso a qualquer grupo, com registro no log.

---

## 15. Modelo de dados

| Tabela | Campos principais | Restrições |
|---|---|---|
| `grupos` | id, nome, codigo_convite, fuso, config (jsonb: dia e hora de abertura, dia e hora do jogo, valor, prazo de pagamento, hora do sorteio, janela do suplente, tolerância de estrelas, limite de repetição, pesos das penalidades), criado_em | codigo_convite único |
| `usuarios` | id, telefone, nome, email (opcional), senha_hash, senha_temporaria (bool), status (ativo, bloqueado), is_superadmin, aceitou_termo_em, criado_em | telefone único |
| `membros` | id, usuario_id, grupo_id, apelido, posicao (linha, goleiro), estrelas (1 a 5, pode ser nulo para goleiro), papel_adm (bool), papel_fiscal (bool), status (pendente, ativo, recusado, inativo), criado_em | único (usuario_id, grupo_id) |
| `jogos` | id, grupo_id, data_hora, valor, status (agendado, aberto, fechado, sorteado, encerrado, arquivado), aberto_em, aberto_por | único (grupo_id, data_hora) |
| `inscricoes` | id, jogo_id, membro_id, tipo (titular, suplente), ordem, posicao (cópia da posição no momento da inscrição), situacao (ativa, cancelada, removida_nao_pago, removida_adm), forma_pagamento (pix, dinheiro, cartao), status_pagamento (pendente, pago, local, contestado), prazo_pagamento, promovido_em, presenca (presente, falta ou nulo), com_advertencia (bool), criado_em | índice único parcial (jogo_id, membro_id) onde situacao = 'ativa' |
| `pagamentos` | id, inscricao_id, valor, codigo_transacao, data_hora_pix, comprovante_path (nulo após a limpeza), contestado, estornado, motivo_estorno, enviado_por, criado_em | - |
| `advertencias` | id, membro_id, jogo_id, motivo, ativa, revogada_por, criado_em | - |
| `sorteios` | id, jogo_id, versao, tipo (automatico, manual), status (rascunho, confirmado, desatualizado, substituido), indice_repeticao, penalidade_total, justificativa_repeticao, criado_por, confirmado_por, confirmado_em | único (jogo_id, versao) |
| `sorteio_alocacoes` | id, sorteio_id, inscricao_id, time (A, B, C), papel (goleiro, linha) | único (sorteio_id, inscricao_id) |
| `avisos` | id, grupo_id, tipo, texto, criado_em | - |
| `push_subscriptions` | id, usuario_id, endpoint, p256dh, auth | endpoint único |
| `sessoes` | id, usuario_id, token_hash, expira_em, criado_em | - |
| `login_tentativas` | id, telefone, sucesso, criado_em | - |
| `logs` | id, grupo_id (nulo se global), usuario_id, acao, entidade, entidade_id, antes (jsonb), depois (jsonb), criado_em | somente inserção |
| `feedbacks` | id, usuario_id (set null), grupo_id (nulo ou set null), tipo (bug, sugestao, duvida), mensagem (5–1000), rota, rotas_recentes, user_agent, viewport, pwa, print_path, status (novo, em_analise, resolvido), nota_interna, criado_em, atualizado_em | índices `(status, criado_em desc)` e `(usuario_id, criado_em desc)` |

- Índices úteis: `inscricoes(jogo_id, situacao, tipo, ordem)`, `sorteio_alocacoes(sorteio_id, time)`, `logs(grupo_id, criado_em)`.
- Concorrência: a função SQL `inscrever(jogo_id, membro_id)` faz a inscrição com `SELECT ... FOR UPDATE` na linha do jogo e decide titular ou suplente dentro da mesma transação.
- O valor do jogo é copiado da configuração do grupo quando o jogo é criado.

---

## 16. Rotas de API

Todas as rotas validam a sessão e a permissão. Erros seguem o formato `{ erro, codigo }`.

### Autenticação

- `POST /api/auth/cadastro`: cria o cadastro pendente, a partir do código de convite
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/me`
- `POST /api/auth/trocar-senha`

### Grupos e configuração

- `GET /api/grupos`: grupos do usuário
- `POST /api/grupos` (superadmin): cria grupo
- `GET /api/grupos/[grupoId]/config`
- `PATCH /api/grupos/[grupoId]/config` (ADM)
- `POST /api/grupos/[grupoId]/convite/renovar` (ADM)

### Membros e cadastros

- `GET /api/grupos/[grupoId]/membros` (estrelas só para fiscal e ADM)
- `PATCH /api/membros/[membroId]/estrelas` (ADM)
- `PATCH /api/membros/[membroId]/papeis` (ADM)
- `GET /api/grupos/[grupoId]/pendentes` (ADM)
- `POST /api/grupos/[grupoId]/pendentes/[membroId]/aprovar` (ADM)
- `POST /api/grupos/[grupoId]/pendentes/[membroId]/recusar` (ADM)
- `POST /api/grupos/[grupoId]/membros/[membroId]/resetar-senha` (ADM)
- `PATCH /api/me/posicao`

### Jogos e lista

- `GET /api/grupos/[grupoId]/jogo-atual`
- `POST /api/jogos/[jogoId]/liberar` (fiscal, ADM)
- `GET /api/jogos/[jogoId]/lista`
- `POST /api/jogos/[jogoId]/inscricoes`: inscrever-se
- `DELETE /api/jogos/[jogoId]/inscricoes/minha`: cancelar a própria inscrição
- `DELETE /api/jogos/[jogoId]/inscricoes/[inscricaoId]` (ADM): remover

### Pagamento

- `PATCH /api/inscricoes/[inscricaoId]/forma-pagamento`
- `POST /api/inscricoes/[inscricaoId]/comprovante/url-upload`: devolve a URL assinada para o envio do arquivo
- `POST /api/inscricoes/[inscricaoId]/comprovante`: registra código, data e hora e o caminho do arquivo
- `POST /api/pagamentos/[pagamentoId]/contestar` (ADM)
- `POST /api/pagamentos/[pagamentoId]/estornar` (ADM)
- `GET /api/jogos/[jogoId]/financeiro` (fiscal, ADM)

### Presença e advertência

- `PATCH /api/inscricoes/[inscricaoId]/presenca` (fiscal, ADM)
- `POST /api/membros/[membroId]/advertencias` (ADM)
- `POST /api/advertencias/[advertenciaId]/revogar` (ADM)

### Sorteio

- `POST /api/jogos/[jogoId]/sorteios/automatico` (fiscal, ADM)
- `POST /api/jogos/[jogoId]/sorteios/rascunho` (fiscal, ADM): cria rascunho manual
- `GET /api/sorteios/[sorteioId]`
- `PATCH /api/sorteios/[sorteioId]/alocacao` (fiscal, ADM): move jogador entre times
- `POST /api/sorteios/[sorteioId]/validar`: devolve regras duras, penalidades e índice de repetição
- `POST /api/sorteios/[sorteioId]/goleiros` (fiscal, ADM): define os goleiros quando não há exatamente 3
- `POST /api/sorteios/[sorteioId]/confirmar` (fiscal, ADM): exige justificativa se o alerta for vermelho

### Avisos e notificações

- `GET /api/grupos/[grupoId]/avisos`: mural
- `GET /api/avisos/[avisoId]/whatsapp`: devolve o link `wa.me` com o texto
- `POST /api/push/inscrever`
- `DELETE /api/push/inscrever`

### Logs

- `GET /api/grupos/[grupoId]/logs` (fiscal, ADM)

### Superadmin

- `GET /api/superadmin/grupos`
- `GET /api/superadmin/usuarios`
- `POST /api/superadmin/usuarios/[usuarioId]/resetar-senha`
- `GET /api/superadmin/feedbacks` (filtros `status` e `tipo`, 100 mais recentes, sem telefone)
- `PATCH /api/superadmin/feedbacks/[feedbackId]` (atualiza `status` e/ou `nota_interna`, registra log)

### Feedback dos jogadores

- `POST /api/feedback/url-upload`: gera URL assinada para envio de print opcional (JPG ou PNG, máx. 2 MB) ao bucket privado
- `POST /api/feedback`: envia relato (`bug`, `sugestao`, `duvida`) com print opcional, limite de 3 envios por hora por usuário e resolução de grupo no servidor

### Sistema

- `GET /api/health`: testa a conexão com o banco
- `GET /api/tick`: protegida por `CRON_SECRET`, chamada pelo cron externo a cada 5 minutos. A limpeza de comprovantes e a retenção de dados rodam dentro do `tick`, sem rota própria.

---

## 17. Estrutura de pastas

A pasta `app/` fica na raiz do projeto. A pasta `src/` fica ao lado dela e guarda o código que não é rota.

    futebol-app/
      AGENTS.md
      README.md
      .env.example
      docs/
        PRD.md
      app/
        layout.tsx
        page.tsx
        manifest.ts
        (publico)/
          login/page.tsx
          cadastro/[codigoConvite]/page.tsx
          termos/page.tsx
        (app)/
          layout.tsx
          inicio/page.tsx
          lista/page.tsx
          minha-inscricao/page.tsx
          times/page.tsx
          perfil/page.tsx
          gestao/
            layout.tsx
            sorteio/page.tsx
            presenca/page.tsx
            pendentes/page.tsx
            membros/page.tsx
            configuracoes/page.tsx
            logs/page.tsx
        superadmin/
          grupos/page.tsx
          usuarios/page.tsx
        api/
      src/
        domain/
          tempo.ts
          cronograma.ts
          inscricao.ts
          pagamento.ts
          permissoes.ts
          sorteio/
            validar.ts
            penalidades.ts
            gerar.ts
            repeticao.ts
        server/
          env.ts
          db.ts
          tick.ts
          logs.ts
          storage.ts
          notificacoes.ts
          guards.ts
          auth/
        components/
        hooks/
        schemas/
        lib/
      supabase/
        migrations/
      tests/
        unit/
        e2e/

Função das pastas principais:

- `app/(publico)`: telas sem login.
- `app/(app)`: telas com login. O `layout.tsx` traz a navegação inferior no celular e a barra lateral no computador.
- `app/(app)/gestao`: telas de fiscal e ADM, com verificação de papel no `layout.tsx`.
- `app/api`: rotas da seção 16.
- `src/domain`: regras de negócio puras, sem acesso ao banco, para facilitar os testes.
- `src/server`: acesso ao banco, sessão, tick, logs, arquivos e notificações. Só roda no servidor.
- `src/schemas`: validações Zod das entradas das rotas.
- `supabase/migrations`: SQL versionado (tabelas, índices e funções).

Variáveis de ambiente:

- Etapa 0: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `APP_URL`, `FUSO` (America/Sao_Paulo).
- Etapa 8: chaves VAPID (pública e privada) para o push.

---

## 18. Ordem de implementação

Cada etapa só começa quando a anterior estiver pronta e testada.

Etapa 0: Base

- Já feito: projeto Next.js criado, repositório no GitHub e deploy na Vercel funcionando.
- Falta: projeto no Supabase, variáveis de ambiente, estrutura de pastas, tabela `grupos`, rotas `/api/health` e `/api/tick`, e o cron externo.
- Pronto quando: `/api/health` responde "conectado" em produção, `/api/tick` recusa sem token e aceita com token, e o cron externo executa a cada 5 minutos.

Etapa 1: Autenticação e grupos

- Cadastro por convite, aprovação, login, sessão, limite de tentativas, troca de senha e senha temporária.
- Superadmin e criação de grupos.
- Pronto quando: um cadastro novo fica pendente, é aprovado pelo ADM e consegue entrar.

Etapa 2: Membros e perfil

- Lista de membros, estrelas (ADM), papéis (ADM) e posição (jogador).
- Pronto quando: o jogador não consegue ver nem alterar estrelas.

Etapa 3: Jogo e lista

- Função `tick`, cronograma, abertura da lista, inscrição com trava de concorrência, lista de titulares e suplentes.
- Pronto quando: 25 pessoas tentando entrar ao mesmo tempo resultam em exatamente 15 titulares e 5 suplentes.

Etapa 4: Cancelamento e promoção

- Cancelamento, remoção dos não pagos às 16:00, promoção automática, prazo de 10 minutos e advertido no fim da fila.
- Pronto quando: os testes da seção 21 sobre promoção passam.

Etapa 5: Pagamento e comprovantes

- Forma de pagamento, upload com compressão, código da transação, contestação, estorno e limpeza na quinta.
- Pronto quando: depois da limpeza, o código e o valor continuam visíveis e o arquivo não existe mais.

Etapa 6: Presença e advertência

- Marcação de presença, advertência por falta com pagamento no local e revogação.

Etapa 7: Sorteio

- Regras de validação (domínio), sorteio automático, montagem manual, goleiros, índice de repetição, confirmação e sorteio desatualizado.
- Os testes unitários das regras vêm antes da interface.
- Pronto quando: 1.000 sorteios automáticos gerados em teste nunca violam as regras duras.

Etapa 8: Notificações

- Mural, Web Push, textos para WhatsApp (`wa.me`) e instrução para iPhone.

Etapa 9: Logs e LGPD

- Tela de logs com filtros, termo de consentimento, retenção de 90 dias e exclusão de conta.

Etapa 10: Refino e entrega

- PWA instalável, layout de computador, testes de ponta a ponta da semana completa e revisão de permissões.

---

## 19. Critérios de aceite

- Dado que a lista tem 15 titulares, quando um novo membro se inscreve, então ele entra como suplente 1.
- Dado que dois membros tentam a última vaga de titular ao mesmo tempo, quando ambos confirmam, então apenas um entra como titular e o outro entra como suplente.
- Dado que um titular cancela às 15:00 de segunda, quando o cancelamento é confirmado, então o primeiro suplente sobe, com prazo até 16:00, e recebe o aviso.
- Dado que um titular não enviou o comprovante do Pix até 16:00, quando o horário passa, então ele vai para "Não pagos" e o suplente sobe com 10 minutos para pagar.
- Dado que um titular escolheu pagamento no local e não compareceu, quando ADM ou fiscal marca a falta, então ele recebe advertência e, no próximo jogo, só entra como suplente, no fim da fila.
- Dado que há exatamente 3 goleiros titulares, quando o sorteio automático é gerado, então cada time tem 1 goleiro, nenhum time tem 2 jogadores de 5 estrelas e nenhum jogador aparece em dois times.
- Dado que o número de goleiros titulares é diferente de 3, quando fiscal ou ADM aciona o sorteio automático, então o sistema bloqueia o automático e libera a montagem manual, com alerta sobre os goleiros.
- Dado que o fiscal move um jogador do Time A para o Time B, quando salva, então o jogador sai do A, entra no B e a alteração fica no log.
- Dado que a montagem manual repete 85% dos pares da semana passada, quando o fiscal monta os times, então o sistema mostra o alerta com o percentual.
- Dado que os times repetem as duas últimas semanas acima do limite, quando o fiscal tenta confirmar, então o sistema exige justificativa.
- Dado que um titular entra ou sai depois da confirmação do sorteio, quando a alteração ocorre, então o sorteio fica "desatualizado" e fiscal e ADM são avisados.
- Dado que o comprovante foi enviado, quando chega quinta às 00:00, então o arquivo é apagado, e código, data, hora e valor continuam visíveis.
- Dado que um usuário esqueceu a senha, quando o ADM gera a senha temporária, então o usuário é obrigado a trocá-la no próximo login.
- Dado que o usuário está no iPhone sem o app instalado, quando acessa o site, então vê a instrução para adicionar à tela inicial antes de receber push.

---

## 20. Premissas confirmadas

- O sorteio exige 15 titulares ativos. Com menos, fica bloqueado.
- O suplente promovido depois das 16:00 pode escolher pagamento no local, além do Pix em 10 minutos.
- "Um de cada nível de estrelas por time" é o ideal, não uma obrigação. A regra R4 é obrigatória.
- O limite do alerta de repetição é 60%, configurável pelo ADM.
- A presença pode ser marcada até quarta às 23:59.
- O jogador cancela a própria inscrição até segunda às 16:00. Depois, só o ADM.
- A advertência pode ser revogada pelo ADM.
- A forma de pagamento pode ser trocada até o prazo de pagamento, com registro no log.

---

## 21. Testes de regra (obrigatórios)

Os testes unitários de `src/domain/` cobrem:

- promoção de suplente antes e depois das 16:00;
- ciclo de promoções até 16:20;
- prazo de pagamento do suplente promovido (até 16:00 ou 10 minutos);
- sorteio automático apenas com exatamente 3 goleiros titulares:
  - com 3 goleiros, gera o sorteio e respeita R1 a R4;
  - com 0, 1, 2, 4 ou mais goleiros, o automático fica bloqueado e o sistema libera a montagem manual por fiscal ou ADM, com alerta;
- validação das regras duras R1 a R4, incluindo o caso com mais de 3 jogadores de 5 estrelas;
- cálculo das penalidades E1 a E5;
- cálculo do índice de repetição, incluindo o caso sem pares de referência;
- advertido no fim da fila de suplentes;
- sorteio marcado como desatualizado depois de alteração de titular.

Os testes de ponta a ponta cobrem a semana inteira: abertura na sexta, inscrições, pagamento, segunda às 16:00, sorteio às 16:30, confirmação e limpeza na quinta.

---

## 22. Pontos para revisar depois

Estes pontos não bloqueiam as etapas iniciais. Devem ser decididos antes da etapa indicada.

1. Sorteio com menos de 15 titulares (decidir antes da Etapa 7). Regra atual: bloqueado. Se faltar jogador e não houver suplente, não haverá sorteio no sistema. Alternativa a avaliar: o ADM libera o sorteio com aviso e times incompletos.
2. Efeito da contestação de comprovante (decidir antes da Etapa 5). Definir se o pagamento contestado volta para pendente e se bloqueia o sorteio.
3. Novas inscrições depois que a lista fecha e uma vaga abre (decidir antes da Etapa 3). Definir se a lista volta a aceitar inscrições e até que horário.