# DECISÕES — Módulo Churrasco (Gate A)
**Data:** 04/12/2026 | **Respondidas por:** dono do projeto | **Plano de referência:** `PLANO_CHURRASCO_ANTIGRAVITY.md` v1.3

> Este arquivo **prevalece sobre o plano** onde houver diferença. Itens marcados `[ASSUNÇÃO]` são interpretações a confirmar no Gate 0.

---

## 1. Decisões respondidas

| ID | Decisão | Resposta |
|---|---|---|
| D1 | Perfis do churrasco | **Confirmado** o mapa da seção 9 do plano: FISCAL e ADM operam o evento (criar evento e itens, check-in, sorteio de itens, ver financeiro e logs); só o ADM mexe em dinheiro (custo real, rateio, contestação, estorno, reembolso). Sem dupla checagem |
| D2 | Como o dinheiro entra no caixa | **Opção (b):** o sistema cria a movimentação no caixa com `idempotency_key` `churrasco:<evento>:<cobranca>`, em categoria própria. Se o mês do caixa estiver fechado, bloqueia com aviso "reabra o mês" |
| D3 | Pagamento do rateio | **Segue a regra dos jogos:** Pix com comprovante validado fica "pago" sem aprovação manual; dinheiro/cartão fica "no local"; o ADM contesta e estorna; reembolso e estorno são **registro**, sem transferência de dinheiro |
| D4 | Desconto para quem não bebe | **Opção (b):** "tarifa sem álcool" declarada abertamente. **Contexto informado:** a bebida geralmente é do local alugado e só o churrasco (comida) entra no custo |
| D5 | Origem do custo | **Padrão: paga o caixa.** Alternativa: **rateio**, em que cada um paga um valor para o Pix do grupo |
| D6 | Check-in (`compareceu`) | **Ok:** FISCAL ou ADM marcam, aceitando quem chegou sem confirmar |
| D7 | Fechamento do prazo de confirmação | **Ok:** automático pelo `tick`; ADM reabre |
| D8 | Acompanhantes | **Ok, acrescentados "por fora":** só contagem (adulto/criança), sem cadastro nominal; paga quem convida |
| D9 | FISCAL/ADM confirmam presença por outro membro | **Ok**, com log |
| D10 | Retenção e LGPD | **Ok:** dados por membro seguem 90 dias; agregados sem identificação ficam para a Fase 4; Termo atualizado |
| D11 | Disponibilidade | **Ok:** flag `churrasco_ativo` por grupo em `config` |

---

## 2. Impactos no plano

### D4 — bebidas fora do custo por padrão
- Novo parâmetro do evento: `bebidas_incluidas` (padrão **`false`**).
- Com `false`: a calculadora **não calcula** cerveja, refri/água e gelo `[ASSUNÇÃO: gelo segue as bebidas]`; a flag `bebe_alcool` não é coletada; a tarifa sem álcool **não se aplica**.
- Com `true`: valem a tarifa sem álcool (peso 0,7) e os testes 7.1 e 7.2 do plano como estão.
- Carvão, carnes, acompanhamentos e demais itens de comida entram sempre.

**Novo teste fixo do rateio (`bebidas_incluidas = false`)** `[ASSUNÇÃO: criança mantém peso 0,5]`
Custo total R$ 1.850,00 (185.000 centavos); 22 adultos + 3 crianças; 23,5 unidades.

| Perfil | Valor | Qtde | Subtotal |
|---|---|---|---|
| Adulto | 7.872 c | 22 | 173.184 c |
| Criança | 3.936 c | 3 | 11.808 c |
| **Total cobrado** | | | 184.992 c |
| **Resto para o caixa** | | | **8 c** |

### D5 — dois modos de custo e fim do "adiantado"
- `modelo_custo` na v1 vira só dois valores: **`CAIXA`** (o caixa banca, sem cobrança aos membros) e **`RATEIO`** (cada membro paga seu valor ao Pix do grupo; o caixa paga as compras e recebe as cobranças).
- As compras são sempre feitas pelo caixa nos dois modos. Por isso `origem_compra` na v1 fica só com **`CAIXA`**, e `DOACAO` e `ADIANTADO` **saem da v1** (a correção nº 4 do plano fica adiada).
- Se alguém comprar com dinheiro próprio, o ADM lança o reembolso como saída manual no caixa.
- `[ASSUNÇÃO]` "Eu levo" continua existindo só como logística (quem leva o quê), sem efeito financeiro.
- No modo `CAIXA` não há cobrança aos membros: a Fase 3 gera cobranças apenas no modo `RATEIO`. A saída do caixa acontece nos dois modos.

### D2 e D3
Sem mudança no plano. O spike da Fase 0B valida o lançamento no caixa com mês fechado e a unicidade do código Pix entre `pagamentos` e `churrasco_cobrancas`.

### D8 — acompanhantes "por fora"
- Acompanhantes entram **por fora da lista de membros**: o membro informa a quantidade de adultos e crianças, sem nome e sem conta.
- O valor deles entra na **cobrança de quem convida** (padrão de convidados dos jogos).
- `[ASSUNÇÃO]` "por fora" significa fora da lista de membros e somado à cobrança de quem convida. Se a intenção era outra, corrigir no Gate 0.

### D6, D7, D9, D10 e D11
Sem mudança no plano: valem as recomendações da seção 3 do plano.

---

## 3. Decisões abertas
Nenhuma. D1 a D11 estão respondidas. Restam só as `[ASSUNÇÃO]` marcadas acima, que o agente confirma no Gate 0.

---

## 4. Situação dos gates
- **Gate A (D1 a D11):** ✅ respondido por completo. A Fase 0B fica liberada **depois** do Gate 0 (descoberta restante).
- **Próximo passo:** executar a Fase 0 restante. Use este prompt (ele substitui o da seção 13 do plano, porque as decisões já foram respondidas):

```
Leia AGENTS.md, docs/PRD.md, docs/churrasco/PLANO_CHURRASCO_ANTIGRAVITY.md,
docs/churrasco/01-decisoes.md (prevalece sobre o plano) e docs/churrasco/churras.md.
Execute SOMENTE a Fase 0 restante (seção 2 do plano): leitura, sem alterar nenhum arquivo do app.
Gere docs/churrasco/00-descoberta.md respondendo às 7 perguntas com evidência (arquivo e linha)
e confirmando as [ASSUNÇÃO] do 01-decisoes.md.
As decisões D1 a D11 já estão respondidas: não pergunte de novo, só o que for novo.
Pare no Gate 0.
```
