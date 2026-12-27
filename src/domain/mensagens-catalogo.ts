/**
 * Catálogo central de mensagens (Padrão vs. Boleiro) e regras de planos
 * Free / Basic / Pro do Peneira FC.
 */

export type PlanoGrupo = "free" | "basic" | "pro";
export type TomMensagens = "padrao" | "boleiro";

export type EventoBotWhatsapp =
  | "teste"
  | "boas_vindas"
  | "aquecimento_vespera"
  | "pre_abertura_hoje"
  | "lista_aberta"
  | "lembrete_vagas"
  | "lista_completa_dia_jogo"
  | "lembrete_pagamento"
  | "suplente_promovido"
  | "times_confirmados"
  | "sorteio_desatualizado"
  | "partidas_resumo";

export type ComandoRodapeBot =
  | "lista_vagas"
  | "lista_pendentes"
  | "lista_lotada"
  | "times"
  | "pix"
  | "pendentes_cobranca"
  | "pendentes_zerado"
  | "local"
  | "artilheiro"
  | "garcom"
  | "paredao"
  | "ranking"
  | "fregues"
  | "placar"
  | "resenha"
  | "clima_temporal"
  | "clima_garoa"
  | "clima_calor"
  | "clima_frio"
  | "clima_bom";

export const MENSAGEM_COMANDO_APP_SISTEMA = [
  "📲 *Peneira-FC — {grupo}*",
  "",
  "Chega de perder vaga no papo do grupo ou ficar caçando chave Pix na conversa! No app você resolve tudo em segundos:",
  "",
  "• *Lista da semana* — confirma ou sai da vaga em 1 toque",
  "• *Pix e comprovante* — paga e acompanha sua aprovação sem estresse",
  "• *Times sorteados* — escalação equilibrada na palma da mão",
  "• *Partidas e ranking* — placar ao vivo, artilharia, garçons e resenha",
  "",
  "💡 _Dica de vestiário:_ abre o link abaixo no celular e salva na *Tela Inicial* pra usar igual app instalado (e ativar as notificações)!",
  "",
  "🔗 APP_URL",
].join("\n");

export const MAX_VARIANTES_MENSAGEM_BOT = 5;

export const PLANOS_LABEL: Record<PlanoGrupo, string> = {
  free: "Free",
  basic: "Basic",
  pro: "Pro",
};

export function normalizarPlanoGrupo(raw: unknown): PlanoGrupo {
  if (raw === "free" || raw === "basic" || raw === "pro") {
    return raw;
  }
  // Compatibilidade com grupos que tinham "ultra" salvo anteriormente
  if (raw === "ultra") {
    return "pro";
  }
  return "pro";
}

export function planoPermiteBotWhatsapp(plano: PlanoGrupo): boolean {
  return plano !== "free";
}

export function planoUsaMensagensBoleiras(plano: PlanoGrupo): boolean {
  return plano === "pro";
}

export function planoPermiteEditarMensagensBot(plano: PlanoGrupo): boolean {
  return plano === "pro";
}

export function planoPermiteGolPorVoz(plano: PlanoGrupo): boolean {
  return plano === "pro";
}

export function tomDoPlano(plano: PlanoGrupo): TomMensagens {
  return planoUsaMensagensBoleiras(plano) ? "boleiro" : "padrao";
}

/**
 * Variantes boleiras (Plano Pro) para envios automáticos no grupo do WhatsApp.
 */
export const BOT_MENSAGENS_BOLEIRAS: Record<EventoBotWhatsapp, readonly string[]> =
  {
    lista_aberta: [
      "⚽ Abriu a lista! Quem dormir no ponto fica de fora e depois não vem chorar no grupo. Entra no app e garante a sua!",
      "🚨 Lista liberada, bando de enrolado! Quem vacilar vai assistir de longe, com cerveja na mão.",
      "🔥 Lista aberta! Vai de fominha ou fica vendo os outros jogarem, a decisão é sua.",
    ],
    lembrete_vagas: [
      "📢 Faltam {vagas} vaga(s) e vocês aí de migué! {titulares}/{max_titulares} inscritos · 🧤 {goleiros} goleiro(s). Confirma logo!",
      "📢 Vai ter pelada ou reunião de condomínio? {titulares}/{max_titulares} inscritos, {vagas} vaga(s) aberta(s) · 🧤 {goleiros} goleiro(s). Entra na lista, preguiçoso!",
      "⏰ Tá faltando gente! {titulares}/{max_titulares} inscritos · 🧤 {goleiros} goleiro(s). Para de fazer cera e confirma!",
    ],
    suplente_promovido: [
      "🔄 {jogador} saiu da geladeira e virou titular! Agora vai ter que correr, sem desculpa de joelho. {status_pagamento}",
      "🔄 Sorte sua, {jogador}: alguém arregou e você entrou. Não vai pipocar! {status_pagamento}",
      "🔄 {jogador} subiu pra titular! Chega de ficar de paradão, quero ver jogar. {status_pagamento}",
    ],
    times_confirmados: [
      "🏆 Times sorteados! Reclamou, paga a cerveja de todo mundo.\n{times}",
      "🏆 Escalação na mesa! Perna de pau bem distribuído, então sem choro.\n{times}",
      "🏆 Sorteio feito! Quem chorar vai pro gol.\n{times}",
    ],
    sorteio_desatualizado: [
      "⚠️ Mexeram na lista depois do sorteio! Vai ter que refazer, ADM.",
      "⚠️ Alguém entrou ou saiu depois do sorteio e bagunçou os times. Revisa aí!",
      "⚠️ Vacilaram! Mudou a lista depois do sorteio, então o sorteio tá furado.",
    ],
    teste: [
      "🤖 Teste do bot {grupo}!\nOs avisos estão conectados neste grupo. Agora vão ter que aguentar a zoeira.",
      "🤖 Som, 1, 2... Bot {grupo}!\nSe você leu isso, os avisos da partida estão ligados neste grupo.",
    ],
    boas_vindas: [
      "Chegou no vestiário! Confirma sua vaga na lista, confere o Pix e vê quem caiu no seu time.",
      "Bora pro jogo! Acompanha a lista da semana, garante a vaga antes dos fominhas e confere os times.",
      "Tudo pronto pra pelada! Confirma sua presença na lista, acerta o Pix e já se prepara pro confronto.",
    ],
    aquecimento_vespera: [
      "🔥 Amanhã às {hora_abertura} abre a lista! Já vai separando a chuteira e para de inventar dor no joelho — quem dormir no ponto vai assistir do alambrado.",
      "⚽ Alerta de pelada: amanhã às {hora_abertura} a lista tá na pista. Os fominhas já estão aquecendo o dedo!",
      "👟 Aviso pro bando de enrolado: amanhã às {hora_abertura} libera a lista de {grupo}. Quem piscar vai pra suplência!",
    ],
    pre_abertura_hoje: [
      "⏳ {contagem_regressiva} para abrir a lista de {grupo} (às {hora_abertura})! Deixa o dedo no gatilho!",
      "🚨 {contagem_regressiva} pra liberar a lista de {grupo} (às {hora_abertura}) — quem piscar vai pra suplência!",
      "⚡ {contagem_regressiva} para abrir a lista ({hora_abertura})! Quem chegar atrasado vai só torcer!",
    ],
    lista_completa_dia_jogo: [
      "🏟️ Casa cheia pra hoje ({titulares}/{max_titulares})! Mas não desanima na suplência: se algum enrolado esquecer o Pix até as {hora_prazo}, a vaga cai no teu colo.",
      "🔒 Lista lotada pra pelada de hoje ({titulares}/{max_titulares})! Só que o jogo só fecha às {hora_prazo} — quem tá na fila fica ligado que sempre tem quem pipoca no Pix.",
      "✅ Tudo lotado pra hoje ({titulares}/{max_titulares})! Mas o relógio tá correndo até as {hora_prazo}: vacilou no pagamento, a vaga roda!",
    ],
    lembrete_pagamento: [
      "⏳ Lembrete do Pix! O prazo fecha às {hora_prazo} e ainda temos {quantidade} jogador(es) pendente(s):\n{jogadores}",
      "💸 Relógio correndo até as {hora_prazo}! Quem ainda não acertou o Pix pode perder a vaga pra suplência ({quantidade}):\n{jogadores}",
      "⚽ Atenção galera de {grupo}! Prazo do pagamento até as {hora_prazo} — confere quem ainda tá pendente ({quantidade}):\n{jogadores}",
    ],
    partidas_resumo: [
      "🏆 Apito final em {grupo}! {resumo_campeao} ({total_partidas} partida(s)). Quem perdeu já pode ir alongando pra semana que vem!",
      "⚽ Encerrado o expediente em {grupo}! {resumo_campeao} ({total_partidas} partida(s)). O resto agora é resenha!",
      "🥇 Fim de pelada! {resumo_campeao} ({total_partidas} partida(s)). Sem choro, semana que vem tem revanche!",
    ],
  };

/**
 * Rodapés boleiros (Plano Pro) para comandos interativos (!lista, !times, !pix, !local).
 */
export const COMANDOS_RODAPES_BOLEIROS: Record<
  ComandoRodapeBot,
  readonly string[]
> = {
  lista_vagas: [
    "🔥 Ainda tem vaga sobrando — para de fazer cera e confirma!",
    "⚡ Quem dormir no ponto vai assistir de longe!",
    "📢 Tá faltando gente! Confirma logo e fecha essa pelada.",
    "👟 Chuteira no pé e dedo no app! Garante tua vaga antes que feche.",
    "🏃‍♂️ Corre que ainda dá tempo de entrar no time titular!",
  ],
  lista_pendentes: [
    "⏳ Olha a ampulheta rodando aí — paga o Pix antes de perder a vaga!",
    "💸 Tem gente pendente na lista! Paga logo pra não virar suplente.",
    "🚨 Lista cheia, mas com boleto aberto! Quem bobear roda pro banco.",
  ],
  lista_lotada: [
    "🏟️ Casa cheia! Quem ficou de fora agora só torcendo pra alguém arregar.",
    "🔒 Lista lotada! Entra na suplência que sempre tem alguém que pipoca.",
    "🎟️ Ingressos esgotados! Só entra na suplência se alguém der migué.",
    "🔥 Vestiário lotado e todo mundo confirmado — hoje o bicho vai pegar!",
  ],
  times: [
    "🍺 Perna de pau bem distribuído — reclamou, paga a cerveja!",
    "🧤 Escalação na mesa! Quem chorar vai pro gol.",
    "⚽ Times fechados! Agora é resolver na bola, sem choro no vestiário.",
    "📋 Prancheta fechada! Se perder hoje não tem desculpa de panelinha.",
    "🔥 Confronto desenhado! Agora é entrar em campo e mostrar serviço.",
  ],
  pix: [
    '💸 Copia a chave e manda o Pix — sem migué de "esqueci a carteira"!',
    "✅ Pagou, jogou. Sem calote no vestiário!",
    "🔑 Chave na mão! Manda o comprovante no app pra garantir a vaga.",
    "🏦 Faz o Pix certinho, craque — o ADM tá de olho no caixa do grupo!",
  ],
  pendentes_cobranca: [
    "💸 Alô departamento de calote! O Pix tá esperando no app antes que a vaga rode.",
    "⏳ Olha o relógio, craque! Manda o comprovante no app pra não virar suplente.",
    "🚨 Quem deixar pra última hora vai assistir da arquibancada — acerta o Pix no app!",
    "🧾 O caixa do grupo não aceita promessa! Regulariza o Pix no app.",
  ],
  pendentes_zerado: [
    "🏆 Milagre no vestiário! Todo mundo pagou em dia hoje — zero calote!",
    "✅ Caixa limpo! Nenhum pendente na lista, hoje o ADM dorme tranquilo.",
    "💚 Pagamento 100% em dia! Só falta a bola rolar.",
  ],
  local: [
    "⏰ Chega no horário! Atrasado começa no banco.",
    "📍 Sem desculpa de trânsito, o mapa tá aí em cima!",
    "👟 Chuteira no pé e pontualidade, craque!",
    "🚗 Sai cedo de casa pra não perder o aquecimento!",
  ],
  artilheiro: [
    "🎯 Quem tá lá em cima só empurra pro gol — e tem atacante passando fome na tabela!",
    "⚽ Fome de gol! Enquanto uns guardam todo jogo, outros só acertam a trave.",
    "🔥 Artilharia pegando fogo! Bora ver quem vai buscar o líder na próxima pelada.",
    "🥅 Chute calibrado! Quem não tá nessa lista precisa treinar finalização.",
  ],
  garcom: [
    "🍽️ Bandeja pronta! Sem esses caras o artilheiro passava fome.",
    "🎩 Visão de jogo! Tem camisa 10 servindo de graça enquanto uns fominhas só chutam pro mato.",
    "🤝 Passe açucarado! Agradece ao garçom antes de sair comemorando sozinho.",
    "📐 Cruzamento na medida — só faltou o atacante não furar!",
  ],
  paredao: [
    "🧤 Muralha fechada! Tem goleiro fazendo milagre e atacante chorando.",
    "🧱 Fechou o gol! Quem tá no topo merece até desconto no churrasco.",
    "😮‍💨 Vida de goleiro é ingrata — salva dez bolas e o pessoal só lembra da que entrou.",
    "🛡️ Paredão em campo! Se passar da zaga, ainda tem que vencer o dono da meta.",
  ],
  ranking: [
    "🏆 Quem tá no G5 só anda de nariz empinado no vestiário!",
    "📈 Aproveitamento de gente grande! O resto da turma tá correndo atrás do prejuízo.",
    "👑 Tabela não mente! Quem quer moral no grupo tem que ganhar dentro das quatro linhas.",
    "⚡ Disputa acirrada! Uma rodada ruim e já despenca na classificação.",
  ],
  fregues: [
    "🫠 Freguês bom é freguês fiel — voltou pra apanhar de novo e ainda pagou a quadra!",
    "😂 Já pode pedir música no Fantástico de tanto que perdeu! Próxima pelada tem revanche.",
    "📦 Pacote completo de derrota! O time vencedor já tá até cobrando aluguel.",
    "🤡 Hoje não deu nem pro cheiro — melhor ir direto pra resenha do pós-jogo!",
  ],
  placar: [
    "📊 Tá tudo registrado na súmula — sem inventar placar no grupo!",
    "🏟️ Resumo da última batalha! Quem ganhou comemora, quem perdeu treina mais.",
    "⚽ Placar oficial na tela! Próxima rodada é hora de tirar a diferença.",
    "🔥 Teve gol, teve resenha e teve choro — tudo como manda a pelada!",
  ],
  resenha: [
    "🎙️ Dizem que fulano treinou a semana inteira... e na hora H isolou a primeira bola no estacionamento!",
    "🍺 Regra número 1 da pelada: quem perde o gol feito embaixo da trave paga a primeira rodada.",
    "🩺 Cuidado com a lesão misteriosa que só aparece quando o time tá perdendo de três!",
    "🤡 Atacante que só joga parado na banheira já tem cadeira cativa no vestiário.",
    "⚡ Passe errado nunca é culpa de quem chutou — no manual do boleiro, a culpa é sempre da grama!",
  ],
  clima_temporal: [
    "⛈️ Previsão de temporal! Campo vai virar piscina — quem não sabe nadar fica no banco!",
    "🌧️ Vai ter lama e carrinho voador! Leva chuteira de trava e prepara a resenha.",
    "⚡ Toró armado na hora do jogo! Só os raízes entram em campo sem reclamar.",
  ],
  clima_garoa: [
    "🌦️ Pode cair uma garoa na pelada! Jogo raiz, proibido arregar por causa de chuvinha.",
    "💧 Chance de campo molhado! Cuidado pra não escorregar e culpar a chuteira.",
    "🌧️ Chuvinha fina só deixa o passe mais rápido — sem migué de 'molhou meu tênis'!",
  ],
  clima_calor: [
    "🥵 Calor de rachar! Leva água dobrada porque hoje não tem sombra pra fazer cera.",
    "🔥 Sol forte pro jogo! Quem ficar andando em campo vai tomar bronca.",
    "💦 Bafo de vestiário! Hidrata antes porque hoje até o goleiro vai suar a camisa.",
  ],
  clima_frio: [
    "🥶 Friozinho de vestiário! Quem chegar atrasado vai aquecer batendo queixo no banco.",
    "🧥 Tempo gelado! Corre bastante desde o início senão a perna trava.",
    "❄️ Hoje é proibido ficar parado esperando a bola no pé — quem não correr congela!",
  ],
  clima_bom: [
    "☀️ Clima perfeito de estádio! Sem desculpa do São Pedro, só entrar e jogar.",
    "⚽ Tempo firme pro jogo! Tudo conspirando pra uma pelada de respeito.",
    "🏟️ Tapete verde e céu limpo! Hoje quem errar passe não pode culpar o vento.",
  ],
};

export const STATUS_PAGAMENTO_PROMOCAO: Record<
  TomMensagens,
  { local: string; app: string }
> = {
  padrao: {
    local: "Presença já confirmada (pagamento no local).",
    app: "Acesse o app para confirmar o pagamento dentro do prazo.",
  },
  boleiro: {
    local:
      'Presença confirmada, paga no local. E não vem com "esqueci a carteira", que ninguém acredita! 💸',
    app: "Entra no app e paga dentro do prazo, senão a vaga vai pro próximo da fila e já era. ⏳",
  },
};

export const PUSH_MENSAGENS_BOLEIRAS = {
  lista_aberta: {
    titulo: "Abriu a lista, bora! 🚨",
    corpo:
      "⚽ Quem dormir no ponto fica de fora. Entra no app e garante a vaga!",
  },
  lembrete_vagas: {
    titulo: "Faltam {vagas} vaga(s)! 📢",
    corpo:
      "📢 {titulares}/{max_titulares} inscritos · 🧤 {goleiros} goleiro(s). Para de migué e confirma!",
  },
  suplente_promovido: {
    titulo: "Saiu da geladeira! 🔄",
    corpo: "🔄 {jogador} subiu pra titular! {status_pagamento}",
  },
  lembrete_pagamento: {
    titulo: "Lembrete do Pix 💸",
    corpo:
      "⏳ Prazo até as {hora_prazo}! {quantidade} jogador(es) ainda pendente(s) em {grupo}.",
  },
  times_confirmados: {
    titulo: "Escalação na mesa! 🏆",
    corpo: "🏆 Times sorteados! Reclamou, paga a cerveja.\n{times}",
  },
  cadastro_pendente: {
    titulo: "Tem um novato na porta 🚪 {grupo}",
    corpo: "{nome} ({apelido}) quer entrar no grupo. Libera ou manda embora?",
  },
} as const;

export type EventoPlanoSemanal =
  | "aquecimento_vespera"
  | "pre_abertura_hoje"
  | "lista_completa_dia_jogo"
  | "partidas_resumo";

/**
 * Mensagens do Plano Semanal do Mural e Envios (Padrão vs. Boleiro sem palavrão).
 */
export const MENSAGENS_PLANO_SEMANAL: Record<
  EventoPlanoSemanal,
  Record<TomMensagens, readonly string[]>
> = {
  aquecimento_vespera: {
    padrao: [
      "⚽ Amanhã às {hora_abertura} abre a lista de {grupo}! Fiquem atentos para garantir a vaga.",
    ],
    boleiro: [
      "🔥 Amanhã às {hora_abertura} abre a lista! Já vai separando a chuteira e para de inventar dor no joelho — quem dormir no ponto vai assistir do alambrado.",
      "⚽ Alerta de pelada: amanhã às {hora_abertura} a lista tá na pista. Os fominhas já estão aquecendo o dedo!",
      "👟 Aviso pro bando de enrolado: amanhã às {hora_abertura} libera a lista de {grupo}. Quem piscar vai pra suplência!",
    ],
  },
  pre_abertura_hoje: {
    padrao: [
      "⏳ {contagem_regressiva} para abrir a lista de {grupo} (às {hora_abertura})! Fique pronto para confirmar sua vaga.",
    ],
    boleiro: [
      "⏳ {contagem_regressiva} para abrir a lista de {grupo} (às {hora_abertura})! Deixa o dedo no gatilho!",
      "🚨 {contagem_regressiva} pra liberar a lista de {grupo} (às {hora_abertura}) — quem piscar vai pra suplência!",
      "⚡ {contagem_regressiva} para abrir a lista ({hora_abertura})! Quem chegar atrasado vai só torcer!",
    ],
  },
  lista_completa_dia_jogo: {
    padrao: [
      "✅ Lista completa para o jogo de hoje ({titulares}/{max_titulares} confirmados)! Caso haja inadimplentes até as {hora_prazo}, novas vagas poderão ser liberadas para a suplência.",
    ],
    boleiro: [
      "🏟️ Casa cheia pra hoje ({titulares}/{max_titulares})! Mas não desanima na suplência: se algum enrolado esquecer o Pix até as {hora_prazo}, a vaga cai no teu colo.",
      "🔒 Lista lotada pra pelada de hoje ({titulares}/{max_titulares})! Só que o jogo só fecha às {hora_prazo} — quem tá na fila fica ligado que sempre tem quem pipoca no Pix.",
      "✅ Tudo lotado pra hoje ({titulares}/{max_titulares})! Mas o relógio tá correndo até as {hora_prazo}: vacilou no pagamento, a vaga roda!",
    ],
  },
  partidas_resumo: {
    padrao: [
      "🏆 Fim de jogo em {grupo}! {resumo_campeao} ({total_partidas} partida(s) disputada(s)).",
    ],
    boleiro: [
      "🏆 Apito final em {grupo}! {resumo_campeao} ({total_partidas} partida(s)). Quem perdeu já pode ir alongando pra semana que vem!",
      "⚽ Encerrado o expediente em {grupo}! {resumo_campeao} ({total_partidas} partida(s)). O resto agora é resenha!",
      "🥇 Fim de pelada! {resumo_campeao} ({total_partidas} partida(s)). Sem choro, semana que vem tem revanche!",
    ],
  },
};

export const RESUMO_PARTIDAS_WHATSAPP: Record<TomMensagens, readonly string[]> =
  {
    padrao: [
      "📲 Confira os gols, assistências e todos os detalhes no link abaixo:",
    ],
    boleiro: [
      "🔥 O resto agora é resenha! Confere quem cravou, quem deu assistência e os placares no link:",
      "🍺 Quem ganhou comemora, quem perdeu já vai alongando! Todos os gols e detalhes no link:",
      "⚽ Pelada encerrada! Vai lá conferir a artilharia, assistências e placares completos no link:",
      "🏆 Fim de jogo! Quer ver quem brilhou e quem pipocou? Clica no link abaixo:",
    ],
  };

/**
 * Sorteia uma variante da lista evitando repetir a última mensagem enviada.
 */
export function sortearVarianteSemRepetir(
  variantes: readonly string[],
  ultimaMensagem?: string | null,
  randomFn: () => number = Math.random,
): string {
  if (variantes.length === 0) return "";
  if (variantes.length === 1) return variantes[0];

  const ultimaLimpa = (ultimaMensagem ?? "").trim();
  const candidatas = ultimaLimpa
    ? variantes.filter((v) => v.trim() !== ultimaLimpa)
    : [...variantes];

  const pool = candidatas.length > 0 ? candidatas : variantes;
  const idx = Math.min(pool.length - 1, Math.floor(randomFn() * pool.length));
  return pool[idx];
}

/**
 * Seleciona a frase de boas-vindas do card inicial conforme o plano do grupo.
 */
export function selecionarFraseBoasVindas(params: {
  plano: PlanoGrupo;
  variantesCustom?: readonly string[];
  frasePadrao: string;
  randomFn?: () => number;
}): string {
  if (!planoUsaMensagensBoleiras(params.plano)) {
    return params.frasePadrao;
  }
  const variantes =
    planoPermiteEditarMensagensBot(params.plano) &&
    params.variantesCustom &&
    params.variantesCustom.length > 0
      ? params.variantesCustom
      : BOT_MENSAGENS_BOLEIRAS.boas_vindas;

  return sortearVarianteSemRepetir(variantes, null, params.randomFn);
}

/**
 * Mensagens de Pagamento Pix e Envio de Foto / Comprovante (Seção 4 do catálogo).
 */
export const PIX_MENSAGENS = {
  formatoNaoAceito: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "Esse formato foi expulso do campo! Só entra JPG, PNG ou PDF. 🟥"
      : "Formato não aceito. Envie JPG, PNG ou PDF.",

  tamanhoMaximo2Mb: (tom: TomMensagens, isPdf = false) =>
    tom === "boleiro"
      ? "Arquivo mais pesado que goleiro depois de churrasco! Máximo de 2 MB. 🍖"
      : isPdf
        ? "O arquivo PDF deve ter no máximo 2 MB."
        : "O arquivo deve ter no máximo 2 MB.",

  imagemComprimidaGrande: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "Comprimi até onde deu e ainda tá gordo. Tenta outra foto!"
      : "A imagem comprimida ainda passou de 2 MB. Tente outra foto.",

  arquivoVazio: (tom: TomMensagens) =>
    tom === "boleiro"
      ? 'Arquivo vazio, igual promessa de "tô chegando". 🫥'
      : "Arquivo vazio.",

  erroProcessarImagem: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "O navegador deu um carrinho nessa imagem. Tenta outra!"
      : "Não foi possível processar a imagem no navegador.",

  falhaComprimirImagem: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "Deu ruim na hora de comprimir a imagem. Tenta de novo!"
      : "Falha ao comprimir a imagem.",

  arquivoCorrompido: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "Esse arquivo tá mais quebrado que joelho de veterano. Manda um JPG, PNG ou PDF que preste."
      : "O arquivo está corrompido ou não corresponde a um JPG, PNG ou PDF válido.",

  selecioneComprovante: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "Cadê o comprovante? Não dá pra bater pênalti sem bola!"
      : "Selecione o arquivo do comprovante (JPG, PNG ou PDF).",

  erroLerArquivo: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "Não consegui ler esse arquivo. Escolhe outro!"
      : "Não foi possível ler o arquivo selecionado.",

  comprovanteValidadoTitulo: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "✓ Golaço! Comprovante Pix validado."
      : "✓ Comprovante Pix validado",

  valorAcimaAviso: (tom: TomMensagens, recebido: string, esperado: string) =>
    tom === "boleiro"
      ? `Atenção: você pagou R$ ${recebido} e o jogo é R$ ${esperado}. Tá bancando a rodada, craque? Pode confirmar. 😄`
      : `Atenção: o valor no comprovante (R$ ${recebido}) está acima do valor do jogo (R$ ${esperado}). Você pode confirmar normalmente.`,

  naoEhComprovanteFallback: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "Isso aí não é comprovante Pix, é pura enrolação! Manda o comprovante gerado pelo banco."
      : "O arquivo enviado não é um comprovante Pix válido. Envie o comprovante gerado pelo banco.",

  pdfSemTexto: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "Não achei comprovante nenhum nesse arquivo. Manda o print ou PDF legível do banco."
      : "Não foi possível identificar texto de um comprovante Pix neste arquivo. Envie o print ou PDF legível do comprovante gerado pelo banco.",

  pdfNaoParecePix: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "Esse PDF não tem cara de Pix, tem cara de migué. Envia o comprovante oficial do seu banco."
      : "O arquivo enviado não parece ser um comprovante Pix válido. Envie o comprovante oficial gerado pelo aplicativo do seu banco.",

  pixAgendado: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "Pix agendado é promessa, não pagamento! Manda o comprovante depois de concluído. ⏳"
      : "Comprovantes de Pix agendado não são aceitos. Envie o comprovante após a conclusão do pagamento.",

  pixPendenteOuCancelado: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "Esse Pix não saiu nem do vestiário (pendente ou cancelado). Manda um concluído."
      : "O comprovante indica um Pix pendente ou cancelado. Envie um comprovante concluído.",

  valorMenor: (tom: TomMensagens, recebido: string, esperado: string) =>
    tom === "boleiro"
      ? `R$ ${recebido}? O jogo é R$ ${esperado}! Tá de sacanagem? Completa essa grana aí! 💸`
      : `O valor no comprovante (R$ ${recebido}) é menor que o valor do jogo (R$ ${esperado}).`,

  chavePixDiferente: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "Pagou pra quem, mano? A chave do comprovante não é a deste grupo! 🥅"
      : "A chave Pix de destino no comprovante não corresponde à chave Pix configurada para este grupo.",

  codigoNaoConfere: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "O código que você digitou não bate com o do comprovante. Tá inventando moda?"
      : "O código da transação informado não confere com o ID presente no comprovante.",

  e2eTamanhoInvalido: (tom: TomMensagens, tamanho: number) =>
    tom === "boleiro"
      ? `O ID do Pix (E2E) tem que ter 32 caracteres e começar com "E". Você mandou: ${tamanho}. Errou até copiar e colar, hein, craque! 🥅`
      : `O ID da transação Pix (E2E) deve ter exatamente 32 caracteres (começando com "E"). Recebido: ${tamanho}.`,

  e2eFormatoInvalido: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "Esse código tá impedido! 🚩 Usa o ID do comprovante no padrão do Banco Central (ex.: E18236120202612022003...)."
      : 'Código Pix inválido. Use o ID da transação do comprovante no padrão do Banco Central (ex.: E18236120202612022003...).',

  e2eAnoInvalido: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "O ano desse código é de outra Copa. Tá tentando me enrolar? 🏆"
      : "Ano embutido no código da transação Pix é inválido.",

  e2eDataInvalida: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "A data desse código não existe nem no futebol-arte. Confere o comprovante!"
      : "A data/hora embutida no código da transação Pix não é válida.",

  dataHoraInvalida: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "Data e hora inválidas. Até juiz ladrão anulava essa! 🟨"
      : "Data e hora do Pix inválidas.",

  dataHoraFuturo: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "Pagou no futuro? Tá achando que é o Marty McFly da pelada? 🚗⚡"
      : "A data e hora do Pix não podem estar no futuro.",

  e2eFuturo: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "Esse código diz que o Pix é do futuro. Pagamento de vidente não vale! 🔮"
      : "O código da transação Pix indica uma data no futuro.",

  e2eAntigo: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "Esse comprovante é mais velho que a chuteira do Zé! 👟 Passou de 21 dias, manda um fresquinho."
      : "Este código Pix é muito antigo para esta rodada.",

  dataNaoBateE2e: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "A data que você informou não bate com a do comprovante (diferença de +24h). Tá de migué, é? 🕐"
      : "A data/hora informada não bate com a data embutida no código da transação Pix.",

  codigoDuplicado: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "Esse comprovante já foi usado em outro pagamento. Tá tentando dar calote, é? 🔁🚫"
      : "Este código de transação Pix já foi utilizado em outro pagamento.",

  sucessoPagamento: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "✅ Gol! Comprovante validado e pagamento confirmado. Pode entrar em campo! ⚽"
      : "Comprovante validado e enviado! Pagamento confirmado.",

  chaveCopiada: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "Chave Pix copiada! Agora é só pagar, caloteiro! 🔑"
      : "Chave Pix copiada!",

  formaAtualizada: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "Forma de pagamento atualizada. Substituição feita! 🔄"
      : "Forma de pagamento atualizada.",

  naoMarcadoComoPix: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "Sua inscrição não tá marcada como Pix. Tá no jogo errado, craque!"
      : "Sua inscrição não está marcada como Pix.",

  erroIniciarUpload: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "O upload nem saiu do vestiário. Tenta de novo!"
      : "Não foi possível iniciar o upload.",

  falhaEnviarArquivo: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "Deu ruim no envio do comprovante. Tenta de novo!"
      : "Falha ao enviar o arquivo do comprovante.",

  arquivoAusenteServidor: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "O servidor perdeu o comprovante no caminho. Envia o arquivo de novo."
      : "Arquivo do comprovante não encontrado no servidor. Envie o arquivo novamente.",

  erroRegistrarPix: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "Não consegui registrar o seu Pix. Tenta de novo e, se persistir, chama o ADM."
      : "Não foi possível registrar o comprovante.",

  contestadoTitulo: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "🟨 O ADM contestou seu comprovante Pix."
      : "Seu comprovante Pix foi contestado pelo ADM.",

  contestadoSubtitulo: (tom: TomMensagens) =>
    tom === "boleiro"
      ? "Cartão amarelo! Envia um novo comprovante abaixo pra voltar pro jogo."
      : "Envie um novo comprovante abaixo para regularizar.",
} as const;

/**
 * Garante que o título da notificação Web Push identifique o grupo de origem,
 * evitando ambiguidade para quem participa de mais de um grupo no app.
 */
export function formatarTituloPushComGrupo(
  tituloBase: string,
  nomeGrupo?: string | null,
): string {
  const titulo = tituloBase.trim() || "Peneira FC";
  const grupo = nomeGrupo?.trim();
  if (!grupo) return titulo;

  if (titulo.toLowerCase().includes(grupo.toLowerCase())) {
    return titulo;
  }

  return `${titulo} · ${grupo}`;
}
