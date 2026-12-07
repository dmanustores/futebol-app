# PLANO DE ESTRUTURAÇÃO: Módulo Churrasco
**Versão:** 1.1 (rascunho para validação)
**Idioma do produto:** pt-BR | **Moeda:** BRL

---

## 0. INSTRUÇÕES PARA A IA VALIDADORA

Você está recebendo a especificação de um novo módulo para um app já existente. Seu papel é **validar a viabilidade, achar falhas e propor melhorias antes da implementação**. Não implemente nada ainda.

**Faça nesta ordem:**
1. Leia o documento inteiro.
2. Inspecione o código/projeto atual (se disponível) e preencha a seção 2 (Stack).
3. Verifique consistência interna (modelo de dados × regras × telas × fórmulas).
4. Liste ambiguidades, riscos e lacunas.
5. Responda no formato da **seção 16**.

**Regras:**
- Não assuma tecnologias não confirmadas. Marque como `[ASSUNÇÃO]` o que inferir.
- Aponte conflitos com o módulo existente (Jogos/Caixa/Pagamentos).
- Classifique cada problema como 🔴 Bloqueante, 🟡 Importante ou 🟢 Sugestão.

---

## 1. CONTEXTO

Já existe um app para um **grupo de futebol** com:
- Lista de presença de jogos
- Controle de caixa
- Pagamentos de jogos (status pago/pendente)
- Cadastro de membros

**Necessidade:** novo módulo **Churrasco** que reaproveita os **mesmos membros, caixa e pagamentos** para organizar confraternizações: confirmação de presença, lista do que levar, cálculo de quantidades e rateio de custos.

---

## 2. STACK E AMBIENTE (A PREENCHER PELA IA VALIDADORA)

| Item | Valor |
|---|---|
| Frontend | `[DESCOBRIR]` |
| Backend | `[DESCOBRIR]` |
| Banco de dados | `[DESCOBRIR]` |
| Autenticação / perfis | `[DESCOBRIR]` |
| Notificações (push/WhatsApp/e-mail) | `[DESCOBRIR]` |
| Tabelas existentes reaproveitáveis | `[DESCOBRIR: membros, caixa, pagamentos]` |
| Provedor de IA disponível | `[DESCOBRIR]` |

---

## 3. OBJETIVOS E ESCOPO

### 3.1 Objetivos
1. Criar eventos de churrasco e coletar confirmações dos membros.
2. Manter uma lista de itens a levar, com responsável e status.
3. Calcular quantidades sugeridas a partir dos confirmados.
4. Ratear custos e gerar cobranças no módulo de pagamentos existente.
5. (Fase final) Aprender com sobras e faltas de eventos anteriores.

### 3.2 Fora de escopo (v1)
- Pagamento online novo (usa o fluxo de pagamentos existente)
- Integração com delivery ou mercado
- Cardápio com receitas

---

## 4. PERFIS DE USUÁRIO

| Perfil | Permissões |
|---|---|
| **Admin** (organizador/tesoureiro) | Criar/editar/cancelar evento, definir modelo de custo, editar catálogo e itens, marcar itens como "pelo caixa", gerar rateio, lançar sobras |
| **Membro** | Confirmar presença própria (e acompanhantes), assumir/liberar item, ver rateio, pagar |

`[VALIDAR]` Se o app já tem perfis, mapear para eles.

---

## 5. NAVEGAÇÃO E TELAS

```
Grupo
 ├─ Jogos / Lista            (existente)
 ├─ Caixa / Pagamentos       (existente)
 └─ Churrasco                (NOVO)
      ├─ T1 Resumo do próximo evento
      ├─ T2 Confirmações
      ├─ T3 Lista de itens
      ├─ T4 Calculadora
      ├─ T5 Rateio / Financeiro
      └─ T6 Histórico
```

| Tela | Conteúdo principal | Ações |
|---|---|---|
| **T1 Resumo** | Data/hora/local; contadores (confirmados/talvez/sem resposta); custo estimado e por pessoa; itens definidos X/Y; alertas de itens faltando | Confirmar presença, Assumir item, Pagar |
| **T2 Confirmações** | Lista de membros com status e acompanhantes. Flags bebe/come carne aparecem **só para o próprio membro**; o admin vê apenas totais agregados (ver seção 12, Privacidade) | Alterar resposta, enviar lembrete (admin) |
| **T3 Itens** | Tabela por categoria: item, qtde sugerida, responsável, status | "Eu levo", liberar, mudar status, sorteio (admin), marcar "pelo caixa" |
| **T4 Calculadora** | Parâmetros de entrada, resultado sugerido por item | Recalcular, aplicar à lista, comparar com lista atual |
| **T5 Rateio** | Custo total, regras aplicadas, valor por membro, status de pagamento | Gerar cobranças, reembolsos, anexar comprovante |
| **T6 Histórico** | Eventos passados, sobras/faltas, custo por pessoa | Lançar pós-evento, duplicar evento |

### 5.1 Exemplo ilustrativo da T1
```
🔥 Churrasco 15/06 – 13h
👥 25 confirmados | 3 talvez | 8 sem resposta
💰 Custo estimado: R$ 1.850 → R$ 74/pessoa
📋 Itens: 12/18 definidos
⚠️ Faltam: Frango, Gelo, Carvão
[Confirmar presença] [Assumir item] [Pagar]
```

### 5.2 Exemplo ilustrativo da T3 (números meramente ilustrativos)
| Categoria | Item | Qtde sugerida | Responsável | Status |
|---|---|---|---|---|
| Carnes | Picanha / Alcatra | (calculadora) | João | 🟡 Assumido |
| Carnes | Linguiça | (calculadora) | Caixa | ✅ Comprado |
| Carnes | Frango | (calculadora) | — | ⚪ Livre |
| Acompanhamento | Pão de alho | (calculadora) | Pedro | ✅ Levado |
| Bebidas | Cerveja | (calculadora) | Caixa | 🟡 Assumido |
| Bebidas | Refri / Água | (calculadora) | Marcos | ⚪ Livre |
| Outros | Carvão, gelo, sal, copos | (calculadora) | — | ⚪ Livre |

### 5.3 Formas de atribuir item
1. **"Eu levo":** o membro clica em item livre e assume.
2. **Sorteio/rodízio:** o sistema distribui com base em quem levou menos nos últimos eventos (RN10).
3. **Pelo caixa:** o admin marca o item como `origem_compra = CAIXA` e ele entra no rateio.

---

## 6. MODELO DE DADOS

> Os nomes são sugestões. Reaproveitar `membros`, `caixa` e `pagamentos` existentes. `[VALIDAR]` chaves e tipos contra o schema real.

### 6.1 `churrasco_evento`
| Campo | Tipo | Obs |
|---|---|---|
| id | PK | |
| titulo | text | |
| data_hora | datetime | |
| local | text | |
| duracao_horas | int | default 5 |
| prazo_confirmacao | datetime | |
| modelo_custo | enum | `RATEIO_TOTAL`, `CADA_UM_LEVA`, `MISTO` |
| clima | enum | `FRIO`, `AMENO`, `CALOR` |
| orcamento_max | decimal null | |
| status | enum | `RASCUNHO`, `ABERTO`, `FECHADO`, `REALIZADO`, `CANCELADO` |
| config_rateio | json | ver 6.7 |
| criado_por | FK membro | |

### 6.2 `churrasco_confirmacao`
| Campo | Tipo | Obs |
|---|---|---|
| id | PK | |
| evento_id | FK | |
| membro_id | FK | UNIQUE (evento_id, membro_id) |
| resposta | enum | `VOU`, `NAO_VOU`, `TALVEZ`, `SEM_RESPOSTA` |
| adultos_extras | int | default 0 |
| criancas | int | default 0 |
| bebe_alcool | bool | default true. Visível só ao próprio membro; o admin vê agregado |
| come_carne | bool | default true |
| respondeu_em | datetime | usado na regra de "não foi" |
| compareceu | bool null | preenchido pós-evento |

### 6.3 `churrasco_catalogo_item` (padrão sugerido reutilizável)
| Campo | Tipo | Obs |
|---|---|---|
| id | PK | |
| nome | text | |
| categoria | enum | `CARNES`, `ACOMPANHAMENTO`, `BEBIDAS`, `OUTROS` |
| unidade | enum | `KG`, `G`, `UN`, `L`, `LATA` |
| regra_calculo | json | fator por perfil de pessoa, ver 9.2 |
| ativo | bool | |

### 6.4 `churrasco_item`
| Campo | Tipo | Obs |
|---|---|---|
| id | PK | |
| evento_id | FK | |
| catalogo_id | FK null | null = item avulso |
| nome | text | |
| categoria | enum | |
| unidade | enum | |
| qtd_sugerida | decimal | vinda da calculadora |
| qtd_final | decimal | ajustada manualmente |
| responsavel_id | FK membro null | |
| origem_compra | enum | `MEMBRO_LEVA`, `CAIXA` |
| status | enum | `LIVRE`, `ASSUMIDO`, `COMPRADO`, `LEVADO` |
| custo_real | decimal null | |
| comprovante_url | text null | |

### 6.5 `churrasco_calculo_log`
| Campo | Tipo | Obs |
|---|---|---|
| id | PK | |
| evento_id | FK | |
| entrada | json | snapshot dos parâmetros |
| saida_base | json | resultado determinístico |
| ajuste_ia | json null | fatores sugeridos pela IA |
| saida_final | json | |
| criado_em | datetime | |

### 6.6 `churrasco_sobra`
| Campo | Tipo | Obs |
|---|---|---|
| id | PK | |
| evento_id | FK | |
| catalogo_id | FK | |
| qtd_comprada | decimal | |
| qtd_sobrou | decimal | negativo = faltou |

### 6.7 `config_rateio` (JSON no evento)
```json
{
  "peso_adulto_bebe": 1.0,
  "peso_adulto_nao_bebe": 0.7,
  "peso_crianca": 0.5,
  "crianca_gratis": false,
  "acompanhante_pago_por": "MEMBRO_TRAZ",
  "no_show": "PAGA_SEMPRE | PAGA_SE_AVISOU_TARDE | NAO_PAGA",
  "horas_limite_aviso": 24,
  "arredondamento": "CENTAVOS_RESTO_PARA_CAIXA"
}
```

### 6.8 Integração com pagamentos existente
Cada cobrança gerada cria um registro na tabela de pagamentos existente com `origem = 'CHURRASCO'` e `origem_id = evento_id`.
`[VALIDAR]` Se a tabela suporta campo de origem/tipo; se não, propor a mudança mínima.

---

## 7. MÁQUINAS DE ESTADO

**Evento:** `RASCUNHO → ABERTO → FECHADO → REALIZADO` (qualquer estado antes de REALIZADO pode ir para `CANCELADO`)
- `ABERTO`: aceita confirmações
- `FECHADO`: passou o prazo; só o admin altera
- `REALIZADO`: libera lançamento de sobras e rateio final

**Item:** `LIVRE → ASSUMIDO → COMPRADO → LEVADO`
- Membro pode **liberar** (`ASSUMIDO → LIVRE`) até o status `COMPRADO`.
- Item com `origem_compra = CAIXA` pula `ASSUMIDO` e vai direto para `COMPRADO` quando o admin lança o custo.

---

## 8. REGRAS DE NEGÓCIO

| # | Regra |
|---|---|
| RN01 | Um membro tem uma única confirmação por evento. |
| RN02 | `TALVEZ` não entra na contagem base da calculadora. Parâmetro opcional: contar X% dos talvez (default 50%). |
| RN03 | `SEM_RESPOSTA` não entra no cálculo. |
| RN04 | Total de pessoas = Σ (1 + adultos_extras + criancas) dos `VOU`. |
| RN05 | Acompanhantes herdam `bebe_alcool` do membro, salvo informação específica. `[VALIDAR]` se precisa granularidade por acompanhante. |
| RN06 | Quando o total de confirmados mudar mais de 10% desde o último cálculo, notificar o admin: "mudou de X para Y pessoas, recalcular?" Nunca recalcular sozinho itens já `ASSUMIDO` ou além. |
| RN07 | Recálculo atualiza apenas `qtd_sugerida`. `qtd_final` só muda por ação manual. |
| RN08 | Item `ASSUMIDO` sem avanço de status até X horas antes do evento gera lembrete ao responsável. |
| RN09 | Reembolso: membro que comprou com dinheiro próprio anexa comprovante e o valor entra como crédito dele no rateio. |
| RN10 | Rodízio: sorteio ponderado pelo inverso de quantos itens o membro levou nos últimos N eventos (default N = 5). |
| RN11 | No-show segue `config_rateio.no_show`. |
| RN12 | Evento `CANCELADO` cancela cobranças pendentes e preserva as pagas para estorno manual. |

---

## 9. CALCULADORA

### 9.1 Princípio de arquitetura
**A aritmética é feita por código determinístico. A IA só sugere ajustes de fator.**
1. Código calcula a `saida_base` com as regras da tabela 9.2.
2. A IA (opcional) recebe contexto (clima, duração, histórico de sobras) e retorna **multiplicadores por categoria** em JSON validado por schema.
3. Código aplica os multiplicadores limitados a **0,7–1,3** e grava no log.
4. Se a IA falhar ou estiver indisponível, usa-se a `saida_base`.

Isso garante resultados auditáveis e reproduzíveis, e evita a IA "inventar" números.

### 9.2 Regras base (parametrizáveis no catálogo)

| Item | Adulto | Criança | Observação |
|---|---|---|---|
| Carne total | 450 g | 225 g | Só quem `come_carne` |
| Divisão da carne | 50% boi / 25% frango / 25% porco-linguiça | | |
| Pão de alho | 1,5 un | 1 un | |
| Arroz | 80 g | 50 g | |
| Farofa | 50 g | 30 g | |
| Vinagrete | 50 g | 30 g | |
| Cerveja | 4,5 latas | 0 | Só `bebe_alcool` |
| Refri/Água | 0,75 L | 0,75 L | Todos |
| Gelo | 1,5 kg | 1,5 kg | Todos |
| Carvão | 0,4 kg | 0,4 kg | ≈ 1 kg para 2–3 pessoas |

**Ajustes por contexto (antes da IA):**
- `CALOR`: cerveja ×1,2, refri/água ×1,3, gelo ×1,5
- `FRIO`: cerveja ×0,9, gelo ×0,5
- Duração > 5h: bebidas e carne ×(1 + 0,1 por hora extra), máx. ×1,4
- Margem de segurança: +5% em carne e bebida

### 9.3 Entrada (JSON)
```json
{
  "evento_id": 12,
  "adultos_bebem": 17,
  "adultos_nao_bebem": 5,
  "criancas": 3,
  "vegetarianos": 0,
  "duracao_horas": 5,
  "clima": "CALOR",
  "orcamento_max": 2000,
  "historico_sobras": [
    {"categoria": "BEBIDAS", "desvio_pct": -15},
    {"categoria": "CARNES", "desvio_pct": 10}
  ]
}
```

### 9.4 Saída (JSON)
```json
{
  "total_pessoas": 25,
  "itens": [
    {"catalogo_id": 1, "nome": "Carne bovina", "qtd": 5.5, "unidade": "KG"},
    {"catalogo_id": 2, "nome": "Cerveja", "qtd": 90, "unidade": "LATA"}
  ],
  "ajuste_ia": {"BEBIDAS": 0.9, "CARNES": 1.05},
  "justificativa": "Eventos anteriores tiveram 15% de sobra de bebida."
}
```

### 9.5 Inconsistência conhecida (validar)
O rascunho conceitual que originou este plano continha números de exemplo na lista de itens (ex.: 20 kg de picanha para 25 pessoas) que **não batem com a fórmula** da seção 9.2 (≈ 10,6 kg de carne total, ≈ 5,5 kg de boi). Os exemplos da seção 5.2 foram trocados por "(calculadora)". Confirmar se a calculadora é a **única fonte de verdade** das quantidades sugeridas.

---

## 10. RATEIO

### 10.1 Fórmula
```
unidades_pessoa = peso conforme perfil (config_rateio)
total_unidades  = Σ unidades_pessoa de todos que pagam
custo_total     = Σ custo_real dos itens com origem CAIXA
                + Σ reembolsos a membros (RN09)
valor_unidade   = custo_total / total_unidades
valor_membro    = valor_unidade × unidades_membro (incluindo acompanhantes pagos por ele)
                  − crédito de reembolso do membro
```
- Arredondar cada valor para centavos. A diferença residual vai para o caixa.
- Membro com saldo negativo (crédito > débito) gera **reembolso a pagar**, não cobrança.

### 10.2 Modelos de custo
| Modelo | Comportamento |
|---|---|
| `RATEIO_TOTAL` | Todos os itens entram no custo e o total é dividido. |
| `CADA_UM_LEVA` | Sem rateio. Apenas controle de lista. |
| `MISTO` | Itens `origem_compra = CAIXA` entram no rateio. Itens `MEMBRO_LEVA` ficam fora. |

### 10.3 Opções de rateio
- Valor diferente para quem não bebe (desconto)
- Crianças grátis ou com metade do valor
- Acompanhante pago pelo membro que o trouxe
- Reembolso a quem comprou com dinheiro próprio (anexar foto do cupom)
- Quem confirmou e não foi: "paga mesmo assim" ou "só se não avisou até X horas antes"

### 10.4 Geração de cobrança
Ao clicar em **Gerar rateio** (admin), criar registros na tabela de pagamentos existente com status `PENDENTE`, lembrete automático e vínculo ao evento.

---

## 11. NOTIFICAÇÕES

| Gatilho | Destinatário |
|---|---|
| Evento aberto | Todos os membros |
| Prazo de confirmação em 24h, sem resposta | Quem não respondeu |
| Mudança >10% nos confirmados (RN06) | Admin |
| Item assumido sem avanço (RN08) | Responsável |
| Rateio gerado | Pagadores |
| Pagamento pendente | Devedores, a cada X dias |

`[VALIDAR]` Canal disponível (push, WhatsApp, e-mail) e custo.

---

## 12. REQUISITOS NÃO FUNCIONAIS
- **Concorrência:** duas pessoas não podem assumir o mesmo item (usar transação ou lock otimista).
- **Auditoria:** guardar quem mudou o quê (itens e rateio).
- **Mobile first:** uso principal no celular, via link do grupo.
- **Privacidade:** o campo `bebe_alcool` só é visível ao admin de forma agregada (totais), nunca por nome. `[VALIDAR]` como conciliar com o desconto de rateio para quem não bebe, que exige saber quem não bebe.
- **Custo de IA:** no máximo 1 chamada por recálculo, com cache por hash da entrada.
- **Fallback:** o módulo funciona 100% sem IA.

---

## 13. FASES E CRITÉRIOS DE ACEITE

### Fase 1: MVP
Evento + confirmações + lista de itens com responsável e status.
- [ ] Admin cria evento e membros recebem acesso.
- [ ] Membro confirma presença com acompanhantes.
- [ ] Membro assume item livre e dois membros não conseguem assumir o mesmo.
- [ ] Tela de resumo mostra os contadores corretos.

### Fase 2: Calculadora determinística
- [ ] Dado o JSON da 9.3, gera a saída da 9.4 sem IA.
- [ ] Alterar confirmados dispara aviso (RN06).
- [ ] Recálculo não sobrescreve `qtd_final`.

### Fase 3: Rateio integrado ao caixa
- [ ] Os 3 modelos de custo funcionam.
- [ ] Cobranças aparecem na tela de pagamentos existente.
- [ ] A soma das cobranças + resto é igual ao custo total.
- [ ] Reembolso com comprovante entra como crédito.

### Fase 4: IA
- [ ] Ajustes ficam entre 0,7 e 1,3 e são validados por schema.
- [ ] Falha da IA cai no fallback sem erro ao usuário.
- [ ] Lançar sobras alimenta o próximo cálculo.

---

## 14. RISCOS CONHECIDOS
| Risco | Mitigação proposta |
|---|---|
| IA inventa quantidades | Cálculo em código, IA só ajusta fator |
| Dados de sobra insuficientes no início | Usar só regras base até ter ≥3 eventos |
| Membros não respondem | Lembretes e prazo com fechamento automático |
| Disputa sobre no-show | Regra definida antes do evento e visível a todos |
| Mudança tardia de confirmados | RN06 + admin decide recalcular |

---

## 15. PERGUNTAS ABERTAS (a validar com o dono do produto)
1. O prazo de confirmação fecha automaticamente ou o admin fecha?
2. Acompanhantes precisam de nome individual?
3. O admin pode confirmar presença em nome de outro membro?
4. Evento recorrente (ex.: todo fim de mês) é necessário?
5. Quem não é membro (convidado avulso) pode ter acesso?

---

## 16. FORMATO DE RESPOSTA ESPERADO DA IA VALIDADORA

```
## 1. Veredito geral
Viável / Viável com ajustes / Inviável, em até 5 linhas.

## 2. Stack encontrada
Preenchimento da seção 2.

## 3. Compatibilidade com o app existente
Conflitos e reaproveitamentos (membros, caixa, pagamentos).

## 4. Problemas encontrados
| # | Seção | Problema | Gravidade (🔴🟡🟢) | Correção sugerida |

## 5. Lacunas
O que falta na especificação.

## 6. Melhorias sugeridas
Priorizadas por impacto × esforço.

## 7. Plano de implementação ajustado
Fases revisadas, com estimativa de esforço (P/M/G).

## 8. Perguntas que preciso que o dono responda
Máximo de 10, objetivas.
```

---
**Fim do documento.** Não inicie a implementação até receber aprovação explícita.