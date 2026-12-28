const DIAS_SEMANA = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
];

const COOLDOWN_COMANDO_MS = 60_000; // 60s para o mesmo comando no grupo

function ehPlanoBoleiro(cfg) {
  const plano = cfg?.plano || "pro";
  return plano === "pro" || plano === "ultra";
}

function obterFormasPagamentoGrupo(cfg) {
  const raw = cfg?.formas_pagamento_aceitas;
  if (!Array.isArray(raw)) {
    return { aceitaPix: true, aceitaLocal: true };
  }
  const validas = raw.filter(
    (f) => f === "pix" || f === "dinheiro" || f === "cartao",
  );
  if (validas.length === 0) {
    return { aceitaPix: true, aceitaLocal: true };
  }
  return {
    aceitaPix: validas.includes("pix"),
    aceitaLocal: validas.includes("dinheiro") || validas.includes("cartao"),
  };
}

const ultimaFraseComando = new Map();

function sortearFraseComando(chave, lista) {
  if (!lista || lista.length === 0) return "";
  if (lista.length === 1) return lista[0];
  const ultima = ultimaFraseComando.get(chave) || "";
  const candidatas = ultima ? lista.filter((f) => f !== ultima) : lista;
  const pool = candidatas.length > 0 ? candidatas : lista;
  const escolhida = pool[Math.floor(Math.random() * pool.length)];
  ultimaFraseComando.set(chave, escolhida);
  return escolhida;
}

function obterRodapesComando(cfg, chave) {
  if (ehPlanoBoleiro(cfg)) {
    const custom = cfg?.whatsapp_comandos_variantes?.[chave];
    if (Array.isArray(custom)) {
      const limpas = custom
        .filter((item) => typeof item === "string")
        .map((item) => item.trim())
        .filter((item) => item.length > 0)
        .slice(0, 5);
      if (limpas.length > 0) return limpas;
    }
  }
  return RODAPES_BOLEIROS[chave] || FRASES_CLIMA_BOLEIRO[chave.replace(/^clima_/, "")] || [];
}

const RODAPES_BOLEIROS = {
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
};
const COOLDOWN_GLOBAL_GRUPO_MS = 10_000; // 10s entre quaisquer respostas no grupo
const JANELA_LIMITE_MS = 5 * 60_000; // janela de 5 minutos
const MAX_RESPOSTAS_POR_JANELA = 6; // máx. 6 respostas a cada 5 min por grupo
const LINHA_POR_TIME_PADRAO = 4;

function calcularLimitesGrupo(cfg) {
  const rawTimes = Number(cfg?.quantidade_times);
  const times =
    Number.isInteger(rawTimes) && rawTimes >= 2 && rawTimes <= 4 ? rawTimes : 3;
  const rawLinha = Number(cfg?.jogadores_linha_por_time);
  const linha =
    Number.isInteger(rawLinha) && rawLinha >= 3 && rawLinha <= 10
      ? rawLinha
      : LINHA_POR_TIME_PADRAO;
  const rawSuplentes = Number(cfg?.vagas_suplentes);
  const maxSuplentes =
    Number.isInteger(rawSuplentes) && rawSuplentes >= 0 && rawSuplentes <= 15
      ? rawSuplentes
      : 5;
  return {
    quantidadeTimes: times,
    maxTitulares: times * (linha + 1),
    maxSuplentes,
  };
}

function obterNomeInscricao(item) {
  if (item?.eh_convidado) {
    return `${item.convidado_nome || "Convidado"} (Convidado)`;
  }
  const m = Array.isArray(item?.membro) ? item.membro[0] : item?.membro;
  return m?.apelido || "Jogador";
}

function ordenarSuplentes(suplentes) {
  const prioridade = (item) => {
    if (Boolean(item.prazo_pagamento) && item.status_pagamento === "pendente") {
      return 3;
    }
    if (item.eh_convidado) return 2;
    if (item.com_advertencia) return 1;
    return 0;
  };
  return [...suplentes].sort((a, b) => {
    const diff = prioridade(a) - prioridade(b);
    return diff !== 0 ? diff : (a.ordem ?? 0) - (b.ordem ?? 0);
  });
}

const ultimoUsoComando = new Map();
const ultimoUsoGrupo = new Map();
const historicoRespostasGrupo = new Map();

function normalizarComando(texto) {
  const limpo = String(texto || "").trim();
  if (!limpo.startsWith("!") && !limpo.startsWith("/")) return null;
  const primeiraPalavra = limpo.slice(1).split(/\s+/)[0] || "";
  const semAcento = primeiraPalavra
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  switch (semAcento) {
    case "lista":
      return "lista";
    case "times":
    case "time":
    case "sorteio":
      return "times";
    case "pix":
    case "pagamento":
      return "pix";
    case "pendentes":
    case "caloteiros":
    case "caloteiro":
    case "devedores":
      return "pendentes";
    case "local":
    case "horario":
    case "onde":
    case "mapa":
      return "local";
    case "clima":
    case "tempo":
    case "previsao":
    case "previsaotempo":
      return "clima";
    case "artilheiro":
    case "artilheiros":
    case "artilharia":
    case "gols":
      return "artilheiro";
    case "garcom":
    case "garcons":
    case "assistencia":
    case "assistencias":
      return "garcom";
    case "paredao":
    case "goleiro":
    case "goleiros":
      return "paredao";
    case "ranking":
    case "tabela":
    case "lider":
      return "ranking";
    case "fregues":
    case "freguesia":
    case "lanterna":
    case "zoacao":
    case "zoeira":
      return "fregues";
    case "placar":
    case "placares":
    case "resultado":
    case "resultados":
    case "ultimo":
      return "placar";
    case "resenha":
    case "boleiro":
      return "resenha";
    case "app":
    case "site":
    case "link":
    case "baixar":
    case "instalar":
      return "app";
    case "ajuda":
    case "comandos":
    case "menu":
    case "help":
      return "ajuda";
    default:
      return null;
  }
}

function formatarReal(valor) {
  const num = Number(valor);
  if (!Number.isFinite(num)) return "R$ 0,00";
  return `R$ ${num.toFixed(2).replace(".", ",")}`;
}

function formatarDataHora(iso, fuso = "America/Sao_Paulo") {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      timeZone: fuso,
      weekday: "long",
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function iconePagamento(statusPagamento) {
  if (statusPagamento === "pago") return "✅";
  if (statusPagamento === "mensalista") return "📅";
  if (statusPagamento === "local") return "💵";
  if (statusPagamento === "contestado") return "⚠️";
  return "⏳";
}

async function buscarJogoAtual(supabase, grupoId) {
  const { data } = await supabase
    .from("jogos")
    .select(
      "id, data_hora, valor, status, local_override_nome, local_override_url, local_override_lat, local_override_lng",
    )
    .eq("grupo_id", grupoId)
    .in("status", ["agendado", "aberto", "fechado", "sorteado"])
    .order("data_hora", { ascending: true })
    .limit(1)
    .maybeSingle();

  return data ?? null;
}

function resolverLocalEfetivoBot(cfg, jogo) {
  const ovNome =
    typeof jogo?.local_override_nome === "string"
      ? jogo.local_override_nome.trim()
      : "";
  const ovUrl =
    typeof jogo?.local_override_url === "string"
      ? jogo.local_override_url.trim()
      : "";
  const ovLat =
    typeof jogo?.local_override_lat === "number" &&
    Number.isFinite(jogo.local_override_lat)
      ? jogo.local_override_lat
      : null;
  const ovLng =
    typeof jogo?.local_override_lng === "number" &&
    Number.isFinite(jogo.local_override_lng)
      ? jogo.local_override_lng
      : null;

  if (ovNome || ovUrl || (ovLat !== null && ovLng !== null)) {
    return {
      local_nome: ovNome,
      local_url: ovUrl,
      local_lat: ovLat,
      local_lng: ovLng,
    };
  }
  return {
    local_nome:
      typeof cfg?.local_nome === "string" ? cfg.local_nome.trim() : "",
    local_url: typeof cfg?.local_url === "string" ? cfg.local_url.trim() : "",
    local_lat: cfg?.local_lat ?? null,
    local_lng: cfg?.local_lng ?? null,
  };
}

async function responderLista(supabase, grupo, cfg) {
  const jogo = await buscarJogoAtual(supabase, grupo.id);
  const chamadaAppLista = ehPlanoBoleiro(cfg)
    ? "📲 Abre o app *Peneira-FC* pra garantir ou gerenciar sua vaga!"
    : "📲 Confira a lista completa no app *Peneira-FC*.";

  if (!jogo) {
    return [
      `⚽ *${grupo.nome}*`,
      "Nenhuma partida agendada no momento.",
      "",
      chamadaAppLista,
    ].join("\n");
  }

  const { data: inscricoes, error } = await supabase
    .from("inscricoes")
    .select(
      "tipo, ordem, posicao, status_pagamento, eh_convidado, convidado_nome, com_advertencia, prazo_pagamento, membro:membros!inscricoes_membro_id_fkey(apelido)",
    )
    .eq("jogo_id", jogo.id)
    .eq("situacao", "ativa")
    .order("ordem", { ascending: true });

  if (error) {
    console.error("[bot] Erro ao consultar inscricoes em responderLista:", error.message);
  }

  const todas = inscricoes ?? [];
  const { quantidadeTimes, maxTitulares, maxSuplentes } =
    calcularLimitesGrupo(cfg);
  const titulares = todas.filter((i) => i.tipo === "titular");
  const suplentes = ordenarSuplentes(todas.filter((i) => i.tipo === "suplente"));

  const linhas = [
    `⚽ *Lista da partida — ${grupo.nome}*`,
    `📅 ${formatarDataHora(jogo.data_hora, grupo.fuso || "America/Sao_Paulo")}`,
    `💰 Valor: ${formatarReal(jogo.valor)}`,
    "",
  ];

  if (jogo.status === "agendado") {
    linhas.push(
      ehPlanoBoleiro(cfg)
        ? "🔒 A lista ainda não abriu. Calma, ansioso, o ADM nem acordou!"
        : "🔒 A lista ainda não foi liberada.",
    );
  } else {
    const vagasRestantes = Math.max(0, maxTitulares - titulares.length);
    const qtdGoleiros = titulares.filter((i) => i.posicao === "goleiro").length;
    const qtdLinha = titulares.length - qtdGoleiros;

    linhas.push(
      `*Titulares (${titulares.length}/${maxTitulares})*${vagasRestantes > 0 ? ` — ${vagasRestantes} vaga(s)` : " — Lotada"}`,
      `🧤 Goleiros: ${qtdGoleiros}/${quantidadeTimes} · 🏃 Linha: ${qtdLinha}`,
    );

    if (titulares.length === 0) {
      linhas.push("_Nenhum jogador inscrito ainda._");
    } else {
      titulares.forEach((item, idx) => {
        const nome = obterNomeInscricao(item);
        const goleiro = item.posicao === "goleiro" ? " 🧤" : "";
        linhas.push(`${idx + 1}. ${nome}${goleiro} ${iconePagamento(item.status_pagamento)}`);
      });
    }

    if (suplentes.length > 0) {
      const labelSuplentes =
        maxSuplentes > 0
          ? `*Suplentes (${suplentes.length}/${maxSuplentes})*`
          : `*Suplentes (${suplentes.length})*`;
      linhas.push("", labelSuplentes);
      suplentes.forEach((item, idx) => {
        const nome = obterNomeInscricao(item);
        const goleiro = item.posicao === "goleiro" ? " 🧤" : "";
        linhas.push(`${idx + 1}. ${nome}${goleiro}`);
      });
    }

    const { aceitaPix, aceitaLocal } = obterFormasPagamentoGrupo(cfg);
    const temPago = titulares.some((i) => i.status_pagamento === "pago");
    const temMensalista = titulares.some(
      (i) => i.status_pagamento === "mensalista",
    );
    const temLocal = titulares.some((i) => i.status_pagamento === "local");
    const itensLegenda = ["🧤 Goleiro"];
    if (aceitaPix || temPago) itensLegenda.push("✅ Pix pago");
    if (temMensalista) itensLegenda.push("📅 Mensalista");
    if (aceitaLocal || temLocal) itensLegenda.push("💵 No local");
    itensLegenda.push("⏳ Pendente");

    linhas.push("", `_Legenda: ${itensLegenda.join(" · ")}_`);

    if (ehPlanoBoleiro(cfg)) {
      const temPendente = titulares.some(
        (i) => i.status_pagamento === "pendente",
      );
      const chaveRodape =
        vagasRestantes > 0
          ? "lista_vagas"
          : temPendente
            ? "lista_pendentes"
            : "lista_lotada";
      linhas.push(
        "",
        sortearFraseComando(
          `${grupo.id}:${chaveRodape}`,
          obterRodapesComando(cfg, chaveRodape),
        ),
      );
    }
  }

  linhas.push("", chamadaAppLista);

  return linhas.join("\n");
}

async function responderTimes(supabase, grupo, cfg) {
  const jogo = await buscarJogoAtual(supabase, grupo.id);
  const chamadaAppTimes = ehPlanoBoleiro(cfg)
    ? "📲 Confere a escalação completa lá no app *Peneira-FC*!"
    : "📲 Confira os times completos no app *Peneira-FC*.";

  if (!jogo) {
    return [
      `🏆 *Times — ${grupo.nome}*`,
      "Nenhuma partida ativa encontrada.",
      "",
      chamadaAppTimes,
    ].join("\n");
  }

  const { data: sorteio } = await supabase
    .from("sorteios")
    .select("id")
    .eq("jogo_id", jogo.id)
    .eq("status", "confirmado")
    .order("versao", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!sorteio) {
    return [
      `🏆 *Times — ${grupo.nome}*`,
      ehPlanoBoleiro(cfg)
        ? "Os times ainda não foram sorteados. Para de ansiedade, craque!"
        : "Os times desta partida ainda não foram sorteados/confirmados.",
      "",
      chamadaAppTimes,
    ].join("\n");
  }

  const { data: alocacoes, error: errAloc } = await supabase
    .from("sorteio_alocacoes")
    .select(
      "time, papel, inscricao:inscricoes!inner(eh_convidado, convidado_nome, membro:membros!inscricoes_membro_id_fkey(apelido))",
    )
    .eq("sorteio_id", sorteio.id);

  if (errAloc) {
    console.error("[bot] Erro ao consultar alocacoes em responderTimes:", errAloc.message);
  }

  const lista = alocacoes ?? [];
  const cabecalho = ehPlanoBoleiro(cfg)
    ? sortearFraseComando(`${grupo.id}:times`, obterRodapesComando(cfg, "times"))
    : `🏆 *Times confirmados — ${grupo.nome}*`;
  const linhas = [
    cabecalho,
    `📅 ${formatarDataHora(jogo.data_hora, grupo.fuso || "America/Sao_Paulo")}`,
  ];

  const goleirosFixos = lista.filter((a) => a.time === "FIXO");
  if (goleirosFixos.length > 0) {
    linhas.push("", "*Goleiros Fixos (★ Fixo):*");
    for (const g of goleirosFixos) {
      const insc = Array.isArray(g.inscricao) ? g.inscricao[0] : g.inscricao;
      const apelido = obterNomeInscricao(insc);
      linhas.push(`• ${apelido} 🧤 ★ Fixo`);
    }
  }

  for (const letra of ["A", "B", "C", "D"]) {
    const jogadores = lista
      .filter((a) => a.time === letra)
      .sort((a, b) =>
        a.papel === b.papel ? 0 : a.papel === "goleiro" ? -1 : 1,
      );

    if (jogadores.length === 0) continue;

    linhas.push("", `*Time ${letra}:*`);
    for (const j of jogadores) {
      const insc = Array.isArray(j.inscricao) ? j.inscricao[0] : j.inscricao;
      const apelido = obterNomeInscricao(insc);
      linhas.push(
        j.papel === "goleiro" ? `• ${apelido} 🧤 (Goleiro)` : `• ${apelido}`,
      );
    }
  }

  linhas.push("", chamadaAppTimes);

  return linhas.join("\n");
}

async function responderPix(supabase, grupo, cfg) {
  const { aceitaPix } = obterFormasPagamentoGrupo(cfg);
  if (!aceitaPix) {
    return [
      `💳 *Pagamento — ${grupo.nome}*`,
      "Este grupo está configurado para receber somente no local (sem Pix pelo app).",
    ].join("\n");
  }

  const jogo = await buscarJogoAtual(supabase, grupo.id);

  const chavePix = typeof cfg.chave_pix === "string" ? cfg.chave_pix.trim() : "";
  const linhas = [`💳 *Pix da partida — ${grupo.nome}*`];

  if (jogo) {
    linhas.push(`💰 Valor: *${formatarReal(jogo.valor)}*`);
  }

  if (chavePix) {
    linhas.push(`🔑 Chave Pix:\n${chavePix}`);
    if (ehPlanoBoleiro(cfg)) {
      linhas.push(
        "",
        sortearFraseComando(`${grupo.id}:pix`, obterRodapesComando(cfg, "pix")),
      );
    }
  } else {
    linhas.push(
      ehPlanoBoleiro(cfg)
        ? "Nenhuma chave Pix cadastrada. O ADM esqueceu, vai cobrar o cara!"
        : "Nenhuma chave Pix cadastrada nas configurações do grupo ainda.",
    );
  }

  linhas.push(
    "",
    ehPlanoBoleiro(cfg)
      ? "📲 Envie seu comprovante direto no app *Peneira-FC* — sem migué!"
      : "📲 Envie seu comprovante diretamente no app *Peneira-FC*.",
  );

  return linhas.join("\n");
}

async function responderLocal(supabase, grupo, cfg) {
  const jogo = await buscarJogoAtual(supabase, grupo.id);
  const fuso = grupo.fuso || "America/Sao_Paulo";

  const diaNum =
    typeof cfg.dia_jogo === "number" && cfg.dia_jogo >= 0 && cfg.dia_jogo <= 6
      ? cfg.dia_jogo
      : null;
  const diaTexto = diaNum !== null ? DIAS_SEMANA[diaNum] : null;
  const horaTexto =
    typeof cfg.hora_jogo === "string" && cfg.hora_jogo.trim()
      ? cfg.hora_jogo.trim()
      : null;
  const localEfetivo = resolverLocalEfetivoBot(cfg, jogo);
  const localNome = localEfetivo.local_nome || null;
  const localUrl = localEfetivo.local_url || null;

  const linhas = [`📍 *Local e horário — ${grupo.nome}*`];

  if (jogo?.data_hora) {
    linhas.push(`🗓️ Próximo jogo: *${formatarDataHora(jogo.data_hora, fuso)}*`);
  } else if (diaTexto || horaTexto) {
    const horario = [diaTexto, horaTexto ? `às ${horaTexto}` : null]
      .filter(Boolean)
      .join(" ");
    linhas.push(`🗓️ Horário: *${horario}*`);
  }

  if (localNome) {
    linhas.push(`🏟️ Local: *${localNome}*`);
  }

  if (localUrl) {
    linhas.push(`🗺️ Mapa: ${localUrl}`);
  }

  if (linhas.length === 1) {
    linhas.push("Local e horário ainda não foram cadastrados nas configurações.");
  } else if (ehPlanoBoleiro(cfg)) {
    linhas.push(
      "",
      sortearFraseComando(`${grupo.id}:local`, obterRodapesComando(cfg, "local")),
    );
  }

  return linhas.join("\n");
}

function descreverCodigoClima(code) {
  if (code === 0) return { icone: "☀️", texto: "Céu limpo" };
  if (code === 1 || code === 2) return { icone: "⛅", texto: "Parcialmente nublado" };
  if (code === 3) return { icone: "☁️", texto: "Nublado" };
  if (code === 45 || code === 48) return { icone: "🌫️", texto: "Neblina" };
  if ([51, 53, 55, 56, 57].includes(code)) return { icone: "🌦️", texto: "Garoa" };
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) {
    return { icone: "🌧️", texto: "Chuva" };
  }
  if ([95, 96, 99].includes(code)) return { icone: "⛈️", texto: "Temporal" };
  return { icone: "🌤️", texto: "Tempo variável" };
}

const FRASES_CLIMA_BOLEIRO = {
  temporal: [
    "⛈️ Previsão de temporal! Campo vai virar piscina — quem não sabe nadar fica no banco!",
    "🌧️ Vai ter lama e carrinho voador! Leva chuteira de trava e prepara a resenha.",
    "⚡ Toró armado na hora do jogo! Só os raízes entram em campo sem reclamar.",
  ],
  garoa: [
    "🌦️ Pode cair uma garoa na pelada! Jogo raiz, proibido arregar por causa de chuvinha.",
    "💧 Chance de campo molhado! Cuidado pra não escorregar e culpar a chuteira.",
    "🌧️ Chuvinha fina só deixa o passe mais rápido — sem migué de 'molhou meu tênis'!",
  ],
  calor: [
    "🥵 Calor de rachar! Leva água dobrada porque hoje não tem sombra pra fazer cera.",
    "🔥 Sol forte pro jogo! Quem ficar andando em campo vai tomar bronca.",
    "💦 Bafo de vestiário! Hidrata antes porque hoje até o goleiro vai suar a camisa.",
  ],
  frio: [
    "🥶 Friozinho de vestiário! Quem chegar atrasado vai aquecer batendo queixo no banco.",
    "🧥 Tempo gelado! Corre bastante desde o início senão a perna trava.",
    "❄️ Hoje é proibido ficar parado esperando a bola no pé — quem não correr congela!",
  ],
  bom: [
    "☀️ Clima perfeito de estádio! Sem desculpa do São Pedro, só entrar e jogar.",
    "⚽ Tempo firme pro jogo! Tudo conspirando pra uma pelada de respeito.",
    "🏟️ Tapete verde e céu limpo! Hoje quem errar passe não pode culpar o vento.",
  ],
};

function obterPartesIsoNoFuso(iso, fuso) {
  const dt = new Date(iso);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: fuso,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
  }).formatToParts(dt);
  const get = (tipo) => parts.find((p) => p.type === tipo)?.value ?? "00";
  const horaNum = Number(get("hour"));
  const hora = String(horaNum === 24 ? 0 : horaNum).padStart(2, "0");
  return {
    dataLocal: `${get("year")}-${get("month")}-${get("day")}`,
    horaLocal: `${hora}:00`,
  };
}

function extrairCoordsDeUrl(urlStr) {
  if (!urlStr || typeof urlStr !== "string") return null;
  const padroes = [
    /@(-?\d+\.\d+),(-?\d+\.\d+)/,
    /[?&](?:q|query|ll)=(-?\d+\.\d+),(-?\d+\.\d+)/,
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/,
  ];
  for (const regex of padroes) {
    const match = urlStr.match(regex);
    if (match) {
      const lat = Number(match[1]);
      const lng = Number(match[2]);
      if (
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180
      ) {
        return { lat, lng };
      }
    }
  }
  return null;
}

function isDominioMapaPermitido(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== "http:" && u.protocol !== "https:") return false;
    const h = u.hostname.toLowerCase();
    return (
      h === "maps.app.goo.gl" ||
      h === "goo.gl" ||
      h === "maps.google.com" ||
      h === "www.google.com" ||
      h === "google.com" ||
      h === "www.google.com.br" ||
      h === "google.com.br"
    );
  } catch {
    return false;
  }
}

async function resolverCoordenadasGrupo(supabase, grupo, cfg) {
  const latSalva = cfg?.local_lat;
  const lngSalva = cfg?.local_lng;
  if (
    typeof latSalva === "number" &&
    Number.isFinite(latSalva) &&
    typeof lngSalva === "number" &&
    Number.isFinite(lngSalva)
  ) {
    return { lat: latSalva, lng: lngSalva };
  }

  let encontradas = null;
  const localUrl = typeof cfg?.local_url === "string" ? cfg.local_url.trim() : "";

  if (localUrl) {
    encontradas = extrairCoordsDeUrl(localUrl);
    if (!encontradas && isDominioMapaPermitido(localUrl)) {
      try {
        let atual = localUrl;
        for (let salto = 0; salto <= 5; salto++) {
          const res = await fetch(atual, {
            method: "GET",
            redirect: "manual",
            headers: {
              "User-Agent": "FutebolApp/1.0 (https://www.peneira-fc.app.br)",
            },
            signal: AbortSignal.timeout(5_000),
          });
          if (res.status >= 300 && res.status < 400) {
            const loc = res.headers.get("location");
            await res.body?.cancel().catch(() => {});
            if (!loc) break;
            const proximo = new URL(loc, atual).toString();
            if (!isDominioMapaPermitido(proximo)) break;
            atual = proximo;
            continue;
          }
          encontradas = extrairCoordsDeUrl(res.url || atual);
          if (!encontradas && res.body) {
            const reader = res.body.getReader();
            const chunks = [];
            let total = 0;
            const limite = 512 * 1024;
            try {
              while (total < limite) {
                const { done, value } = await reader.read();
                if (done || !value) break;
                const fatia =
                  value.byteLength > limite - total
                    ? value.subarray(0, limite - total)
                    : value;
                chunks.push(fatia);
                total += fatia.byteLength;
              }
            } finally {
              await reader.cancel().catch(() => {});
            }
            const html = new TextDecoder("utf-8", { fatal: false }).decode(
              Buffer.concat(chunks.map((c) => Buffer.from(c))),
            );
            encontradas = extrairCoordsDeUrl(html);
          } else {
            await res.body?.cancel().catch(() => {});
          }
          break;
        }
      } catch {
        // ignora erro ao expandir link curto
      }
    }
  }

  const localNome =
    typeof cfg?.local_nome === "string" ? cfg.local_nome.trim() : "";
  if (!encontradas && localNome.length >= 3) {
    try {
      const geoUrl = new URL("https://nominatim.openstreetmap.org/search");
      geoUrl.searchParams.set("q", localNome);
      geoUrl.searchParams.set("format", "jsonv2");
      geoUrl.searchParams.set("countrycodes", "br");
      geoUrl.searchParams.set("limit", "1");
      const res = await fetch(geoUrl.toString(), {
        headers: {
          "User-Agent": "FutebolApp/1.0 (https://www.peneira-fc.app.br)",
          "Accept-Language": "pt-BR,pt;q=0.9",
        },
        signal: AbortSignal.timeout(5_000),
      });
      if (res.ok) {
        const lista = await res.json();
        const primeiro = Array.isArray(lista) ? lista[0] : null;
        const lat = Number(primeiro?.lat);
        const lng = Number(primeiro?.lon);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          encontradas = { lat, lng };
        }
      }
    } catch {
      // ignora erro no Nominatim
    }
  }

  if (encontradas) {
    // Persiste no grupo para evitar novas consultas nas próximas chamadas
    try {
      await supabase
        .from("grupos")
        .update({
          config: {
            ...(cfg && typeof cfg === "object" ? cfg : {}),
            local_lat: encontradas.lat,
            local_lng: encontradas.lng,
          },
        })
        .eq("id", grupo.id);
    } catch {
      // não impede a resposta caso falhe o cache
    }
  }

  return encontradas;
}

const CACHE_CLIMA_TTL_MS = 10 * 60 * 1000;
const cacheClima = new Map();
const CACHE_ESTACAO_METAR_TTL_MS = 24 * 60 * 60 * 1000;
const cacheEstacaoMetar = new Map();
const contagemClimaDia = new Map();

const AVISO_FIXO_CLIMA_BASE =
  "⚠️ _Lembrete, isso é apenas previsão, nosso compromisso são com os jogos e não com o clima, se liga Jogadô!_";

const AVISOS_FIXOS_CLIMA_SISTEMA = [
  AVISO_FIXO_CLIMA_BASE,
  "⚠️ _Vish, os boleiros acham que sou a Maju do Tempo, tão de sacanagem no vestiário! Previsão é só palpite, o jogo tá de pé!_",
  "⚠️ _De novo olhando o tempo? Aqui não tem jornal não, boleiro — chova ou faça sol, o apito tá marcado!_",
  "⚠️ _Já consultaram a previsão hoje mais do que o placar! Lembra: clima muda, nosso compromisso com a pelada não._",
  "⚠️ _Calma, meteorologista de vestiário! Isso é só previsão — separa a chuteira que o compromisso é com o jogo!_",
];

export function resetarContagemClimaDia() {
  contagemClimaDia.clear();
  for (const chave of Array.from(ultimaFraseComando.keys())) {
    if (chave.endsWith(":clima_aviso_fixo")) {
      ultimaFraseComando.delete(chave);
    }
  }
}

export function obterAvisoFixoClima(
  grupoId,
  fuso = "America/Sao_Paulo",
  agora = new Date(),
) {
  const { dataLocal } = obterPartesIsoNoFuso(agora.toISOString(), fuso);
  const registro = contagemClimaDia.get(grupoId);
  const total = registro?.data === dataLocal ? registro.total + 1 : 1;
  contagemClimaDia.set(grupoId, { data: dataLocal, total });

  const chaveRodizio = `${grupoId}:clima_aviso_fixo`;
  if (total === 1) {
    ultimaFraseComando.set(chaveRodizio, AVISO_FIXO_CLIMA_BASE);
    return AVISO_FIXO_CLIMA_BASE;
  }

  return sortearFraseComando(chaveRodizio, AVISOS_FIXOS_CLIMA_SISTEMA);
}

function classificarCategoriaClima(temp, chuvaMm, probChuva, ehTemporal, ehGaroa) {
  if (ehTemporal) return "temporal";
  if (ehGaroa) return "garoa";
  if (Number.isFinite(temp) && temp >= 29) return "calor";
  if (Number.isFinite(temp) && temp <= 16) return "frio";
  return "bom";
}

function descreverSimboloMetNorway(symbolCode, chuvaMm) {
  const base = String(symbolCode || "").replace(/_(day|night|polartwilight)$/i, "");
  if (base.includes("thunder")) {
    return { icone: "⛈️", texto: "Temporal", temporal: true, garoa: false };
  }
  if (base.includes("heavyrain")) {
    return { icone: "🌧️", texto: "Chuva forte", temporal: true, garoa: false };
  }
  if (base.includes("lightrain")) {
    return { icone: "🌦️", texto: "Garoa", temporal: false, garoa: true };
  }
  if (base.includes("rain") || base.includes("sleet")) {
    const forte = chuvaMm >= 3;
    return { icone: "🌧️", texto: forte ? "Chuva forte" : "Chuva", temporal: forte, garoa: !forte };
  }
  if (base.includes("fog")) {
    return { icone: "🌫️", texto: "Neblina", temporal: false, garoa: false };
  }
  if (base.includes("cloudy") && !base.includes("partly")) {
    return { icone: "☁️", texto: "Nublado", temporal: false, garoa: false };
  }
  if (base.includes("partlycloudy")) {
    return { icone: "⛅", texto: "Parcialmente nublado", temporal: false, garoa: false };
  }
  if (base.includes("fair") || base.includes("clearsky")) {
    return { icone: "☀️", texto: "Céu limpo", temporal: false, garoa: false };
  }
  return { icone: "🌤️", texto: "Tempo variável", temporal: false, garoa: false };
}

async function buscarEstacoesMetarProximas(lat, lng) {
  const chave = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const emCache = cacheEstacaoMetar.get(chave);
  if (emCache && Date.now() - emCache.ts < CACHE_ESTACAO_METAR_TTL_MS) {
    return emCache.ids;
  }

  const minLat = (lat - 0.6).toFixed(3);
  const maxLat = (lat + 0.6).toFixed(3);
  const minLon = (lng - 0.6).toFixed(3);
  const maxLon = (lng + 0.6).toFixed(3);
  const url = `https://aviationweather.gov/api/data/stationinfo?bbox=${minLat},${minLon},${maxLat},${maxLon}&format=json`;
  const res = await fetch(url, {
    headers: {
      "User-Agent": "PeneiraFC-Bot/1.0 https://www.peneira-fc.app.br",
    },
    signal: AbortSignal.timeout(3_500),
  });
  if (!res.ok) return [];
  const lista = await res.json();
  if (!Array.isArray(lista)) return [];

  const ids = lista
    .map((est) => {
      const id = typeof est?.icaoId === "string" ? est.icaoId.trim() : "";
      const eLat = Number(est?.lat);
      const eLon = Number(est?.lon);
      if (!id || !Number.isFinite(eLat) || !Number.isFinite(eLon)) return null;
      return { id, dist: (eLat - lat) ** 2 + (eLon - lng) ** 2 };
    })
    .filter(Boolean)
    .sort((a, b) => a.dist - b.dist)
    .slice(0, 3)
    .map((item) => item.id);

  cacheEstacaoMetar.set(chave, { ts: Date.now(), ids });
  return ids;
}

async function consultarMetarAgora(lat, lng) {
  try {
    const ids = await buscarEstacoesMetarProximas(lat, lng);
    if (ids.length === 0) return null;

    const url = `https://aviationweather.gov/api/data/metar?ids=${encodeURIComponent(ids.join(","))}&format=json`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "PeneiraFC-Bot/1.0 https://www.peneira-fc.app.br",
      },
      signal: AbortSignal.timeout(3_000),
    });
    if (!res.ok) return null;
    const lista = await res.json();
    if (!Array.isArray(lista) || lista.length === 0) return null;

    const agoraSeg = Math.floor(Date.now() / 1000);
    let melhor = null;
    let menorDist = Infinity;
    for (const est of lista) {
      const temp = Number(est?.temp);
      const obsTime = Number(est?.obsTime ?? 0);
      const eLat = Number(est?.lat);
      const eLon = Number(est?.lon);
      if (!Number.isFinite(temp) || !Number.isFinite(eLat) || !Number.isFinite(eLon)) {
        continue;
      }
      if (obsTime > 0 && agoraSeg - obsTime > 2 * 3600) continue;
      const dist = (eLat - lat) ** 2 + (eLon - lng) ** 2;
      if (dist < menorDist) {
        menorDist = dist;
        melhor = temp;
      }
    }
    return melhor;
  } catch {
    return null;
  }
}

async function consultarMetNorway(lat, lng, jogoDataHoraIso) {
  try {
    const url = `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${lat.toFixed(4)}&lon=${lng.toFixed(4)}`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "PeneiraFC-Bot/1.0 https://www.peneira-fc.app.br",
      },
      signal: AbortSignal.timeout(7_000),
    });
    if (!res.ok) {
      console.error("[bot] MET Norway HTTP", res.status);
      return null;
    }
    const json = await res.json();
    const series = json?.properties?.timeseries;
    if (!Array.isArray(series) || series.length === 0) return null;

    const alvoMs = new Date(jogoDataHoraIso).getTime();
    let melhor = null;
    let menorDiff = Infinity;
    for (const item of series) {
      const ms = new Date(item?.time).getTime();
      if (!Number.isFinite(ms)) continue;
      const diff = Math.abs(ms - alvoMs);
      if (diff < menorDiff) {
        menorDiff = diff;
        melhor = item;
      }
    }
    if (!melhor || menorDiff > 3 * 60 * 60 * 1000) return null;

    const agoraMs = Date.now();
    let melhorAgora = series[0];
    let menorDiffAgora = Infinity;
    for (const item of series) {
      const ms = new Date(item?.time).getTime();
      if (!Number.isFinite(ms)) continue;
      const diff = Math.abs(ms - agoraMs);
      if (diff < menorDiffAgora) {
        menorDiffAgora = diff;
        melhorAgora = item;
      }
    }
    const tempAgoraBruto = Number(melhorAgora?.data?.instant?.details?.air_temperature);
    const tempAgora = Number.isFinite(tempAgoraBruto) ? tempAgoraBruto : null;

    const instant = melhor.data?.instant?.details ?? {};
    const prox1h = melhor.data?.next_1_hours;
    const prox6h = melhor.data?.next_6_hours;
    const prox = prox1h || prox6h || melhor.data?.next_12_hours || {};
    const divisorHoras = prox1h ? 1 : prox6h ? 6 : 12;
    const temp = Number(instant.air_temperature);
    const ventoKmh = Number(instant.wind_speed ?? 0) * 3.6;
    const chuvaMmBruta = Number(prox?.details?.precipitation_amount ?? 0);
    const chuvaMm = divisorHoras === 1 ? chuvaMmBruta : Number((chuvaMmBruta / divisorHoras).toFixed(1));
    const desc = descreverSimboloMetNorway(prox?.summary?.symbol_code, chuvaMm);

    const ehTemporal = desc.temporal || chuvaMm >= 3;
    const ehGaroa = !ehTemporal && (desc.garoa || chuvaMm >= 0.3);

    return {
      temp,
      tempAgora,
      probChuva: null,
      chuvaMm,
      ventoKmh,
      icone: desc.icone,
      texto: desc.texto,
      categoria: classificarCategoriaClima(temp, chuvaMm, null, ehTemporal, ehGaroa),
    };
  } catch (err) {
    console.error("[bot] Falha MET Norway:", err?.message || err);
    return null;
  }
}

async function consultarOpenMeteo(lat, lng, fuso, dataLocal, chaveAlvo) {
  try {
    const url = new URL("https://api.open-meteo.com/v1/forecast");
    url.searchParams.set("latitude", String(lat));
    url.searchParams.set("longitude", String(lng));
    url.searchParams.set("current", "temperature_2m,weather_code");
    url.searchParams.set(
      "hourly",
      "temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m",
    );
    url.searchParams.set("timezone", fuso);
    url.searchParams.set("start_date", dataLocal);
    url.searchParams.set("end_date", dataLocal);

    const res = await fetch(url.toString(), {
      headers: {
        "User-Agent": "PeneiraFC-Bot/1.0 https://www.peneira-fc.app.br",
      },
      signal: AbortSignal.timeout(6_000),
    });
    if (!res.ok) {
      const corpo = await res.text().catch(() => "");
      console.error("[bot] Open-Meteo HTTP", res.status, corpo.slice(0, 160));
      return {
        foraDoAlcance: res.status === 400 && /range|date/i.test(corpo),
        dados: null,
      };
    }

    const json = await res.json();
    const horarios = json?.hourly?.time;
    const idx = Array.isArray(horarios) ? horarios.indexOf(chaveAlvo) : -1;
    if (idx === -1) return { foraDoAlcance: false, dados: null };

    const temp = Number(json.hourly.temperature_2m?.[idx]);
    const probChuva = Number(json.hourly.precipitation_probability?.[idx] ?? 0);
    const chuvaMm = Number(json.hourly.precipitation?.[idx] ?? 0);
    const weatherCode = Number(json.hourly.weather_code?.[idx] ?? 0);
    const ventoKmh = Number(json.hourly.wind_speed_10m?.[idx] ?? 0);
    const desc = descreverCodigoClima(weatherCode);

    const ehTemporal =
      weatherCode >= 95 ||
      [63, 65, 81, 82].includes(weatherCode) ||
      chuvaMm >= 3;
    const ehGaroa =
      !ehTemporal &&
      ([51, 53, 55, 56, 57, 61, 66, 67, 80].includes(weatherCode) ||
        probChuva >= 40 ||
        chuvaMm >= 0.3);

    const tempAgoraBruto = Number(json?.current?.temperature_2m);
    const tempAgora = Number.isFinite(tempAgoraBruto) ? tempAgoraBruto : null;
    const weatherCodeAgora = Number(json?.current?.weather_code);
    const descAgora = Number.isFinite(weatherCodeAgora)
      ? descreverCodigoClima(weatherCodeAgora)
      : null;

    return {
      foraDoAlcance: false,
      dados: {
        temp,
        tempAgora,
        iconeAgora: descAgora?.icone ?? null,
        textoAgora: descAgora?.texto ?? null,
        probChuva,
        chuvaMm,
        ventoKmh,
        icone: desc.icone,
        texto: desc.texto,
        categoria: classificarCategoriaClima(temp, chuvaMm, probChuva, ehTemporal, ehGaroa),
      },
    };
  } catch (err) {
    console.error("[bot] Falha Open-Meteo:", err?.message || err);
    return { foraDoAlcance: false, dados: null };
  }
}

async function consultarWttrIn(lat, lng, dataLocal, horaLocal) {
  try {
    const url = `https://wttr.in/${lat.toFixed(4)},${lng.toFixed(4)}?format=j1`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "PeneiraFC-Bot/1.0",
      },
      signal: AbortSignal.timeout(7_000),
    });
    if (!res.ok) {
      console.error("[bot] wttr.in HTTP", res.status);
      return null;
    }
    const json = await res.json();
    const dia = Array.isArray(json?.weather)
      ? json.weather.find((d) => d?.date === dataLocal)
      : null;
    const slots = dia?.hourly;
    if (!Array.isArray(slots) || slots.length === 0) return null;

    const horaAlvo = Number(horaLocal.slice(0, 2)) * 100;
    let melhor = slots[0];
    let menorDiff = Infinity;
    for (const s of slots) {
      const diff = Math.abs(Number(s?.time ?? 0) - horaAlvo);
      if (diff < menorDiff) {
        menorDiff = diff;
        melhor = s;
      }
    }

    const temp = Number(melhor.tempC);
    const probChuva = Number(melhor.chanceofrain ?? 0);
    const chuvaMm = Number(melhor.precipMM ?? 0);
    const ventoKmh = Number(melhor.windspeedKmph ?? 0);
    const wwo = Number(melhor.weatherCode ?? 113);

    let icone = "🌤️";
    let texto = "Tempo variável";
    let ehTemporal = false;
    let ehGaroa = false;

    if (wwo === 200 || wwo >= 386) {
      icone = "⛈️";
      texto = "Temporal";
      ehTemporal = true;
    } else if ([302, 305, 308, 356, 359].includes(wwo) || chuvaMm >= 3 || probChuva >= 70) {
      icone = "🌧️";
      texto = "Chuva";
      ehTemporal = chuvaMm >= 3 || probChuva >= 70;
      ehGaroa = !ehTemporal;
    } else if (wwo >= 263 || probChuva >= 40 || chuvaMm >= 0.3) {
      icone = "🌦️";
      texto = "Garoa";
      ehGaroa = true;
    } else if (wwo === 113) {
      icone = "☀️";
      texto = "Céu limpo";
    } else if (wwo === 116) {
      icone = "⛅";
      texto = "Parcialmente nublado";
    } else if (wwo === 119 || wwo === 122) {
      icone = "☁️";
      texto = "Nublado";
    }

    const tempAgoraBruto = Number(json?.current_condition?.[0]?.temp_C);
    const tempAgora = Number.isFinite(tempAgoraBruto) ? tempAgoraBruto : null;

    return {
      temp,
      tempAgora,
      probChuva,
      chuvaMm,
      ventoKmh,
      icone,
      texto,
      categoria: classificarCategoriaClima(temp, chuvaMm, probChuva, ehTemporal, ehGaroa),
    };
  } catch (err) {
    console.error("[bot] Falha wttr.in:", err?.message || err);
    return null;
  }
}

async function responderClima(supabase, grupo, cfg) {
  const jogo = await buscarJogoAtual(supabase, grupo.id);
  const localEfetivo = resolverLocalEfetivoBot(cfg, jogo);
  const coords = await resolverCoordenadasGrupo(supabase, grupo, {
    ...cfg,
    ...localEfetivo,
  });
  if (!coords) {
    return [
      `🌦️ *Clima da partida — ${grupo.nome}*`,
      "Localização no mapa ainda não cadastrada. Peça ao ADM para selecionar o endereço do campo em *Configurações → Dados do Grupo*.",
    ].join("\n");
  }
  const { lat, lng } = coords;

  if (!jogo) {
    return [
      `🌦️ *Clima da partida — ${grupo.nome}*`,
      "Nenhuma partida agendada no momento para consultar a previsão.",
    ].join("\n");
  }

  const fuso = grupo.fuso || "America/Sao_Paulo";
  const { dataLocal, horaLocal } = obterPartesIsoNoFuso(jogo.data_hora, fuso);
  const chaveAlvo = `${dataLocal}T${horaLocal}`;
  const chaveCache = `${grupo.id}:${lat.toFixed(3)},${lng.toFixed(3)}:${chaveAlvo}`;

  let clima = null;
  const emCache = cacheClima.get(chaveCache);
  if (emCache && Date.now() - emCache.ts < CACHE_CLIMA_TTL_MS) {
    clima = emCache.dados;
  }

  let foraDoAlcance = false;
  if (!clima) {
    // 1. Dispara estação real (METAR) em paralelo com Open-Meteo (horário até 15 dias + chance de chuva)
    const [metarTemp, om] = await Promise.all([
      consultarMetarAgora(lat, lng),
      consultarOpenMeteo(lat, lng, fuso, dataLocal, chaveAlvo),
    ]);
    foraDoAlcance = om.foraDoAlcance;
    clima = om.dados;

    // 2. Fallback: MET Norway
    if (!clima && !foraDoAlcance) {
      clima = await consultarMetNorway(lat, lng, jogo.data_hora);
    }

    // 3. Fallback: wttr.in (cobre próximos 3 dias)
    if (!clima && !foraDoAlcance) {
      clima = await consultarWttrIn(lat, lng, dataLocal, horaLocal);
    }

    // Calibra temperatura atual e previsão de curto prazo (<= 6h) com a estação real METAR
    if (clima && Number.isFinite(metarTemp)) {
      const modeloAgora = clima.tempAgora;
      clima = { ...clima, tempAgora: metarTemp };

      const horasAteJogo =
        (new Date(jogo.data_hora).getTime() - Date.now()) / (60 * 60 * 1000);
      if (
        horasAteJogo > 0 &&
        horasAteJogo <= 6 &&
        Number.isFinite(modeloAgora) &&
        Number.isFinite(clima.temp)
      ) {
        const fator = Math.max(0, 1 - horasAteJogo / 8);
        const tempCalibrada = clima.temp + (metarTemp - modeloAgora) * fator;
        clima = {
          ...clima,
          temp: tempCalibrada,
          categoria: classificarCategoriaClima(
            tempCalibrada,
            clima.chuvaMm,
            clima.probChuva,
            clima.categoria === "temporal",
            clima.categoria === "garoa",
          ),
        };
      }
    }

    if (clima) {
      cacheClima.set(chaveCache, { ts: Date.now(), dados: clima });
    }
  }

  if (foraDoAlcance) {
    return [
      `🌦️ *Clima da partida — ${grupo.nome}*`,
      `📅 ${formatarDataHora(jogo.data_hora, fuso)}`,
      "Previsão disponível apenas para partidas nos próximos 15 dias.",
    ].join("\n");
  }

  if (!clima) {
    return [
      `🌦️ *Clima da partida — ${grupo.nome}*`,
      `📅 ${formatarDataHora(jogo.data_hora, fuso)}`,
      "Não foi possível consultar os serviços de previsão do tempo agora. Tente novamente em instantes!",
    ].join("\n");
  }

  const localNome = localEfetivo.local_nome || null;

  const sufixoMm = clima.chuvaMm > 0 ? ` (${clima.chuvaMm.toFixed(1)} mm)` : "";
  const linhaChuva =
    clima.probChuva !== null
      ? `💧 Chance de chuva: *${Math.round(clima.probChuva)}%*${sufixoMm}`
      : clima.chuvaMm > 0
        ? `💧 Chuva prevista: *${clima.chuvaMm.toFixed(1)} mm*`
        : "💧 Chuva prevista: *Sem chuva (0 mm)*";

  const boleiro = ehPlanoBoleiro(cfg);
  const tempAgoraTxt = Number.isFinite(clima.tempAgora)
    ? `${Math.round(clima.tempAgora)}°C`
    : null;
  const tempJogoTxt = Number.isFinite(clima.temp)
    ? `${Math.round(clima.temp)}°C`
    : "--";

  const dataHoraJogo = formatarDataHora(jogo.data_hora, fuso);
  const linhasAgora = [];
  if (clima.textoAgora) {
    linhasAgora.push(`${clima.iconeAgora || "🌤️"} Tempo: *${clima.textoAgora}*`);
  }
  if (tempAgoraTxt) {
    linhasAgora.push(`🌡️ Temperatura: *${tempAgoraTxt}*`);
  }

  const linhas = [
    `🌦️ *Previsão do tempo — ${grupo.nome}*`,
    ...(localNome ? [`🏟️ Local: *${localNome}*`] : []),
    ...(linhasAgora.length > 0
      ? [
          "",
          boleiro ? "📍 *Agora no campo:*" : "📍 *Agora:*",
          ...linhasAgora,
        ]
      : []),
    "",
    boleiro
      ? `⚽ *Pro jogo (${dataHoraJogo}):*`
      : `📅 *Previsão pro jogo (${dataHoraJogo}):*`,
    `${clima.icone} Condição: *${clima.texto}*`,
    boleiro
      ? `🌡️ Na hora do apito (${horaLocal}): *${tempJogoTxt}*`
      : `⏰ Temperatura (${horaLocal}): *${tempJogoTxt}*`,
    linhaChuva,
    `💨 Vento: *${Number.isFinite(clima.ventoKmh) ? `${Math.round(clima.ventoKmh)} km/h` : "--"}*`,
  ];

  if (boleiro) {
    linhas.push(
      "",
      sortearFraseComando(
        `${grupo.id}:clima:${clima.categoria}`,
        obterRodapesComando(cfg, `clima_${clima.categoria}`),
      ),
    );
  }

  linhas.push("", obterAvisoFixoClima(grupo.id, fuso));

  return linhas.join("\n");
}

async function responderPendentes(supabase, grupo, cfg) {
  const jogo = await buscarJogoAtual(supabase, grupo.id);
  const boleiro = ehPlanoBoleiro(cfg);
  const chamadaApp = boleiro
    ? "📲 Regulariza pelo app *Peneira-FC* pra garantir sua vaga!"
    : "📲 Regularize seu pagamento pelo app *Peneira-FC*.";

  if (!jogo) {
    return `⚽ *${grupo.nome}*\nNenhuma partida agendada no momento.`;
  }

  if (jogo.status === "agendado") {
    return [
      `⚽ *Pendentes — ${grupo.nome}*`,
      `📅 ${formatarDataHora(jogo.data_hora, grupo.fuso || "America/Sao_Paulo")}`,
      "",
      boleiro
        ? "🔒 A lista ainda não abriu. Ninguém tá devendo nada ainda!"
        : "🔒 A lista ainda não foi liberada.",
    ].join("\n");
  }

  const { data: inscricoes, error } = await supabase
    .from("inscricoes")
    .select(
      "tipo, ordem, status_pagamento, eh_convidado, convidado_nome, membro:membros!inscricoes_membro_id_fkey(apelido)",
    )
    .eq("jogo_id", jogo.id)
    .eq("situacao", "ativa")
    .eq("tipo", "titular")
    .in("status_pagamento", ["pendente", "contestado"])
    .order("ordem", { ascending: true });

  if (error) {
    console.error("[bot] Erro ao consultar pendentes:", error.message);
  }

  const pendentes = inscricoes ?? [];
  const horaPrazo =
    typeof cfg?.hora_prazo_pagamento === "string" &&
    cfg.hora_prazo_pagamento.trim()
      ? cfg.hora_prazo_pagamento.trim()
      : "16:00";

  const linhas = [
    `💸 *Pendentes de pagamento — ${grupo.nome}*`,
    `📅 ${formatarDataHora(jogo.data_hora, grupo.fuso || "America/Sao_Paulo")}`,
    `⏳ Prazo: *${horaPrazo}*`,
    "",
  ];

  if (pendentes.length === 0) {
    linhas.push(
      boleiro
        ? sortearFraseComando(
            `${grupo.id}:pendentes_zerado`,
            obterRodapesComando(cfg, "pendentes_zerado"),
          )
        : "✅ Todos os titulares já acertaram o pagamento!",
    );
    return linhas.join("\n");
  }

  linhas.push(`*Aguardando pagamento (${pendentes.length}):*`);
  pendentes.forEach((item, idx) => {
    const membro = Array.isArray(item.membro) ? item.membro[0] : item.membro;
    const nome = item.eh_convidado
      ? `${item.convidado_nome || "Convidado"} (Convidado)`
      : membro?.apelido || "Jogador";
    const statusTxt =
      item.status_pagamento === "contestado" ? " ⚠️ (contestado)" : " ⏳";
    linhas.push(`${idx + 1}. ${nome}${statusTxt}`);
  });

  linhas.push(
    "",
    boleiro
      ? sortearFraseComando(
          `${grupo.id}:pendentes_cobranca`,
          obterRodapesComando(cfg, "pendentes_cobranca"),
        )
      : chamadaApp,
  );

  if (boleiro) {
    linhas.push(chamadaApp);
  }

  return linhas.join("\n");
}

function medalhaPosicao(idx) {
  if (idx === 0) return "🥇";
  if (idx === 1) return "🥈";
  if (idx === 2) return "🥉";
  return `${idx + 1}.`;
}

function obterAnoAtualGrupo(fuso = "America/Sao_Paulo") {
  try {
    const anoStr = new Intl.DateTimeFormat("en-CA", {
      timeZone: fuso,
      year: "numeric",
    }).format(new Date());
    const parsed = Number(anoStr);
    return Number.isInteger(parsed) && parsed >= 2020 ? parsed : new Date().getFullYear();
  } catch {
    return new Date().getFullYear();
  }
}

async function buscarEstatisticasTemporadaGrupo(supabase, grupoId, fuso) {
  const ano = obterAnoAtualGrupo(fuso);
  const inicioAno = `${ano}-01-01`;

  const [membrosRes, statsRes] = await Promise.all([
    supabase
      .from("membros")
      .select("id, apelido, posicao, mostrar_no_ranking")
      .eq("grupo_id", grupoId)
      .eq("status", "ativo"),
    supabase
      .from("estatisticas_rodada")
      .select(
        "membro_id, papel, partidas, vitorias, empates, derrotas, gols, assistencias, gols_sofridos",
      )
      .eq("grupo_id", grupoId)
      .gte("data_jogo", inicioAno),
  ]);

  if (membrosRes.error || statsRes.error) {
    console.error(
      "[bot] Erro ao consultar estatisticas da temporada:",
      membrosRes.error?.message || statsRes.error?.message,
    );
    return { ano, jogadores: [] };
  }

  const mapaMembros = new Map();
  for (const m of membrosRes.data ?? []) {
    if (m.mostrar_no_ranking === false) continue;
    mapaMembros.set(m.id, {
      membroId: m.id,
      apelido: m.apelido || "Jogador",
      posicao: m.posicao === "goleiro" ? "goleiro" : "linha",
      partidas: 0,
      vitorias: 0,
      empates: 0,
      derrotas: 0,
      gols: 0,
      assistencias: 0,
      golsSofridos: 0,
      partidasGoleiro: 0,
    });
  }

  for (const r of statsRes.data ?? []) {
    const item = mapaMembros.get(r.membro_id);
    if (!item) continue;
    const p = Number(r.partidas) || 0;
    item.partidas += p;
    item.vitorias += Number(r.vitorias) || 0;
    item.empates += Number(r.empates) || 0;
    item.derrotas += Number(r.derrotas) || 0;
    item.gols += Number(r.gols) || 0;
    item.assistencias += Number(r.assistencias) || 0;
    item.golsSofridos += Number(r.gols_sofridos) || 0;
    if (r.papel === "goleiro") {
      item.partidasGoleiro += p;
    }
  }

  return { ano, jogadores: Array.from(mapaMembros.values()) };
}

async function buscarUltimaRodadaComPartidas(supabase, grupoId) {
  const { data: jogos, error: errJogos } = await supabase
    .from("jogos")
    .select("id, data_hora, status")
    .eq("grupo_id", grupoId)
    .order("data_hora", { ascending: false })
    .limit(6);

  if (errJogos || !jogos?.length) return null;

  for (const jogo of jogos) {
    const { data: partidas, error: errPart } = await supabase
      .from("partidas")
      .select("numero, time_casa, time_visitante, gols_casa, gols_visitante, vencedor, status")
      .eq("jogo_id", jogo.id)
      .eq("status", "encerrada")
      .order("numero", { ascending: true });

    if (!errPart && partidas && partidas.length > 0) {
      return { jogo, partidas };
    }
  }

  return null;
}

function resumirTabelaTimesRodada(partidas) {
  const tabela = new Map();
  const garantir = (letra) => {
    if (!letra || letra === "empate") return null;
    if (!tabela.has(letra)) {
      tabela.set(letra, {
        time: letra,
        pontos: 0,
        jogos: 0,
        vitorias: 0,
        empates: 0,
        derrotas: 0,
        golsPro: 0,
        golsContra: 0,
      });
    }
    return tabela.get(letra);
  };

  for (const p of partidas) {
    const casa = garantir(p.time_casa);
    const vis = garantir(p.time_visitante);
    const gc = Number(p.gols_casa) || 0;
    const gv = Number(p.gols_visitante) || 0;
    if (casa) {
      casa.jogos += 1;
      casa.golsPro += gc;
      casa.golsContra += gv;
    }
    if (vis) {
      vis.jogos += 1;
      vis.golsPro += gv;
      vis.golsContra += gc;
    }

    if (p.vencedor === p.time_casa && casa && vis) {
      casa.pontos += 3;
      casa.vitorias += 1;
      vis.derrotas += 1;
    } else if (p.vencedor === p.time_visitante && casa && vis) {
      vis.pontos += 3;
      vis.vitorias += 1;
      casa.derrotas += 1;
    } else if (casa && vis) {
      casa.pontos += 1;
      casa.empates += 1;
      vis.pontos += 1;
      vis.empates += 1;
    }
  }

  return Array.from(tabela.values()).sort((a, b) => {
    if (b.pontos !== a.pontos) return b.pontos - a.pontos;
    if (b.vitorias !== a.vitorias) return b.vitorias - a.vitorias;
    const saldoA = a.golsPro - a.golsContra;
    const saldoB = b.golsPro - b.golsContra;
    if (saldoB !== saldoA) return saldoB - saldoA;
    return b.golsPro - a.golsPro;
  });
}

async function responderArtilheiro(supabase, grupo, cfg) {
  const { ano, jogadores } = await buscarEstatisticasTemporadaGrupo(
    supabase,
    grupo.id,
    grupo.fuso || "America/Sao_Paulo",
  );
  const top = jogadores
    .filter((j) => j.gols > 0)
    .sort((a, b) => {
      if (b.gols !== a.gols) return b.gols - a.gols;
      if (b.assistencias !== a.assistencias) return b.assistencias - a.assistencias;
      return a.partidas - b.partidas;
    })
    .slice(0, 5);

  if (top.length === 0) {
    return [
      `⚽ *Artilharia ${ano} — ${grupo.nome}*`,
      "🥅 Nenhum gol registrado na temporada ainda — tá todo mundo com o pé torto!",
    ].join("\n");
  }

  const linhas = [`⚽ *Artilharia ${ano} — ${grupo.nome}*`, ""];
  top.forEach((j, idx) => {
    linhas.push(
      `${medalhaPosicao(idx)} *${j.apelido}* — ${j.gols} gol(s) (${j.partidas} j)`,
    );
  });

  if (ehPlanoBoleiro(cfg)) {
    const rodape = sortearFraseComando(
      `${grupo.id}:artilheiro`,
      obterRodapesComando(cfg, "artilheiro"),
    );
    if (rodape) linhas.push("", rodape);
  }
  return linhas.join("\n");
}

async function responderGarcom(supabase, grupo, cfg) {
  const { ano, jogadores } = await buscarEstatisticasTemporadaGrupo(
    supabase,
    grupo.id,
    grupo.fuso || "America/Sao_Paulo",
  );
  const top = jogadores
    .filter((j) => j.assistencias > 0)
    .sort((a, b) => {
      if (b.assistencias !== a.assistencias) return b.assistencias - a.assistencias;
      if (b.gols !== a.gols) return b.gols - a.gols;
      return a.partidas - b.partidas;
    })
    .slice(0, 5);

  if (top.length === 0) {
    return [
      `🍽️ *Garçons ${ano} — ${grupo.nome}*`,
      "😅 Nenhuma assistência registrada na temporada ainda — só tem fominha em campo!",
    ].join("\n");
  }

  const linhas = [`🍽️ *Garçons ${ano} — ${grupo.nome}*`, ""];
  top.forEach((j, idx) => {
    linhas.push(
      `${medalhaPosicao(idx)} *${j.apelido}* — ${j.assistencias} assist(s) (${j.partidas} j)`,
    );
  });

  if (ehPlanoBoleiro(cfg)) {
    const rodape = sortearFraseComando(
      `${grupo.id}:garcom`,
      obterRodapesComando(cfg, "garcom"),
    );
    if (rodape) linhas.push("", rodape);
  }
  return linhas.join("\n");
}

async function responderParedao(supabase, grupo, cfg) {
  const { ano, jogadores } = await buscarEstatisticasTemporadaGrupo(
    supabase,
    grupo.id,
    grupo.fuso || "America/Sao_Paulo",
  );
  const goleiros = jogadores
    .filter((j) => j.partidasGoleiro > 0)
    .map((j) => ({
      ...j,
      mediaSofridos: j.golsSofridos / j.partidasGoleiro,
    }))
    .sort((a, b) => {
      if (a.mediaSofridos !== b.mediaSofridos) return a.mediaSofridos - b.mediaSofridos;
      if (b.partidasGoleiro !== a.partidasGoleiro) {
        return b.partidasGoleiro - a.partidasGoleiro;
      }
      return b.vitorias - a.vitorias;
    })
    .slice(0, 5);

  if (goleiros.length === 0) {
    return [
      `🧤 *Paredões ${ano} — ${grupo.nome}*`,
      "🥅 Ainda não há partidas de goleiro registradas na temporada.",
    ].join("\n");
  }

  const linhas = [`🧤 *Paredões ${ano} — ${grupo.nome}*`, ""];
  goleiros.forEach((g, idx) => {
    linhas.push(
      `${medalhaPosicao(idx)} *${g.apelido}* — ${g.mediaSofridos.toFixed(2).replace(".", ",")} gol/j (${g.golsSofridos} em ${g.partidasGoleiro} j)`,
    );
  });

  if (ehPlanoBoleiro(cfg)) {
    const rodape = sortearFraseComando(
      `${grupo.id}:paredao`,
      obterRodapesComando(cfg, "paredao"),
    );
    if (rodape) linhas.push("", rodape);
  }
  return linhas.join("\n");
}

async function responderRanking(supabase, grupo, cfg) {
  const { ano, jogadores } = await buscarEstatisticasTemporadaGrupo(
    supabase,
    grupo.id,
    grupo.fuso || "America/Sao_Paulo",
  );
  const tabela = jogadores
    .filter((j) => j.partidas > 0)
    .map((j) => ({
      ...j,
      aproveitamento: Math.round(
        ((j.vitorias * 3 + j.empates) / (j.partidas * 3)) * 100,
      ),
    }))
    .sort((a, b) => {
      if (b.vitorias !== a.vitorias) return b.vitorias - a.vitorias;
      if (b.aproveitamento !== a.aproveitamento) return b.aproveitamento - a.aproveitamento;
      return b.gols - a.gols;
    })
    .slice(0, 5);

  if (tabela.length === 0) {
    return [
      `🏆 *Ranking ${ano} — ${grupo.nome}*`,
      "📊 Ainda não há partidas computadas nesta temporada.",
    ].join("\n");
  }

  const linhas = [`🏆 *Ranking ${ano} — ${grupo.nome}*`, ""];
  tabela.forEach((j, idx) => {
    linhas.push(
      `${medalhaPosicao(idx)} *${j.apelido}* — ${j.vitorias}V · ${j.aproveitamento}% aprov. (${j.partidas} j)`,
    );
  });

  if (ehPlanoBoleiro(cfg)) {
    const rodape = sortearFraseComando(
      `${grupo.id}:ranking`,
      obterRodapesComando(cfg, "ranking"),
    );
    if (rodape) linhas.push("", rodape);
  }
  return linhas.join("\n");
}

async function responderFregues(supabase, grupo, cfg) {
  const fuso = grupo.fuso || "America/Sao_Paulo";
  const ultima = await buscarUltimaRodadaComPartidas(supabase, grupo.id);

  if (!ultima) {
    const { ano, jogadores } = await buscarEstatisticasTemporadaGrupo(
      supabase,
      grupo.id,
      fuso,
    );
    const lanternas = jogadores
      .filter((j) => j.partidas >= 2)
      .map((j) => ({
        ...j,
        aproveitamento: Math.round(
          ((j.vitorias * 3 + j.empates) / (j.partidas * 3)) * 100,
        ),
      }))
      .sort((a, b) => {
        if (a.aproveitamento !== b.aproveitamento) return a.aproveitamento - b.aproveitamento;
        return b.derrotas - a.derrotas;
      })
      .slice(0, 3);

    if (lanternas.length === 0) {
      return [
        `🤡 *Freguesia — ${grupo.nome}*`,
        "📊 Ainda não há rodadas encerradas suficientes pra apontar o freguês!",
      ].join("\n");
    }

    const linhas = [`🤡 *Lanterna da Temporada ${ano} — ${grupo.nome}*`, ""];
    lanternas.forEach((j, idx) => {
      linhas.push(
        `${idx + 1}. *${j.apelido}* — ${j.derrotas}D / ${j.partidas} j (${j.aproveitamento}% aprov.)`,
      );
    });
    if (ehPlanoBoleiro(cfg)) {
      const rodape = sortearFraseComando(
        `${grupo.id}:fregues`,
        obterRodapesComando(cfg, "fregues"),
      );
      if (rodape) linhas.push("", rodape);
    }
    return linhas.join("\n");
  }

  const tabela = resumirTabelaTimesRodada(ultima.partidas);
  const campeao = tabela[0];
  const lanterna = tabela[tabela.length - 1];

  let maiorGoleada = null;
  for (const p of ultima.partidas) {
    const diff = Math.abs((Number(p.gols_casa) || 0) - (Number(p.gols_visitante) || 0));
    if (!maiorGoleada || diff > maiorGoleada.diff) {
      maiorGoleada = { ...p, diff };
    }
  }

  const { data: sorteio } = await supabase
    .from("sorteios")
    .select("id")
    .eq("jogo_id", ultima.jogo.id)
    .in("status", ["confirmado", "desatualizado"])
    .order("versao", { ascending: false })
    .limit(1)
    .maybeSingle();

  let jogadoresLanterna = [];
  if (sorteio && lanterna) {
    const { data: aloc } = await supabase
      .from("sorteio_alocacoes")
      .select(
        "papel, inscricao:inscricoes!inner(eh_convidado, convidado_nome, membro:membros!inscricoes_membro_id_fkey(apelido))",
      )
      .eq("sorteio_id", sorteio.id)
      .eq("time", lanterna.time);

    jogadoresLanterna = (aloc ?? []).map((a) => {
      const insc = Array.isArray(a.inscricao) ? a.inscricao[0] : a.inscricao;
      return obterNomeInscricao(insc);
    });
  }

  const linhas = [
    `🤡 *Resenha da Freguesia — ${grupo.nome}*`,
    `📅 ${formatarDataHora(ultima.jogo.data_hora, fuso)}`,
    "",
  ];

  if (campeao) {
    linhas.push(
      `🏆 *Dono da pelada:* Time ${campeao.time} (${campeao.pontos} pts · ${campeao.vitorias}V)`,
    );
  }
  if (lanterna && (!campeao || lanterna.time !== campeao.time)) {
    linhas.push(
      `🏮 *Freguês do dia:* Time ${lanterna.time} (${lanterna.pontos} pts · ${lanterna.derrotas}D · saldo ${lanterna.golsPro - lanterna.golsContra})`,
    );
  }
  if (maiorGoleada && maiorGoleada.diff > 0) {
    linhas.push(
      `💥 *Maior atropelo:* Time ${maiorGoleada.time_casa} ${maiorGoleada.gols_casa} x ${maiorGoleada.gols_visitante} Time ${maiorGoleada.time_visitante}`,
    );
  }
  if (jogadoresLanterna.length > 0) {
    linhas.push("", `🫣 *Elenco do Time ${lanterna.time}:* ${jogadoresLanterna.join(", ")}`);
  }

  if (ehPlanoBoleiro(cfg)) {
    const rodape = sortearFraseComando(
      `${grupo.id}:fregues`,
      obterRodapesComando(cfg, "fregues"),
    );
    if (rodape) linhas.push("", rodape);
  }
  return linhas.join("\n");
}

async function responderPlacar(supabase, grupo, cfg) {
  const fuso = grupo.fuso || "America/Sao_Paulo";
  const ultima = await buscarUltimaRodadaComPartidas(supabase, grupo.id);

  if (!ultima) {
    return [
      `📊 *Placares — ${grupo.nome}*`,
      "⚽ Ainda não há partidas encerradas registradas para mostrar o placar.",
    ].join("\n");
  }

  const tabela = resumirTabelaTimesRodada(ultima.partidas);
  const exibidas = ultima.partidas.slice(-10);

  const linhas = [
    `📊 *Placares da última rodada — ${grupo.nome}*`,
    `📅 ${formatarDataHora(ultima.jogo.data_hora, fuso)}`,
    "",
  ];

  if (ultima.partidas.length > exibidas.length) {
    linhas.push(`_(Mostrando as últimas ${exibidas.length} de ${ultima.partidas.length} partidas)_`);
  }

  for (const p of exibidas) {
    linhas.push(
      `• Jogo ${p.numero}: *Time ${p.time_casa}* ${p.gols_casa} x ${p.gols_visitante} *Time ${p.time_visitante}*`,
    );
  }

  if (tabela.length > 0) {
    linhas.push("", "*Classificação do dia:*");
    tabela.forEach((t, idx) => {
      const saldo = t.golsPro - t.golsContra;
      const saldoStr = saldo > 0 ? `+${saldo}` : `${saldo}`;
      linhas.push(
        `${medalhaPosicao(idx)} *Time ${t.time}* — ${t.pontos} pts (${t.vitorias}V ${t.empates}E ${t.derrotas}D · SG ${saldoStr})`,
      );
    });
  }

  if (ehPlanoBoleiro(cfg)) {
    const rodape = sortearFraseComando(
      `${grupo.id}:placar`,
      obterRodapesComando(cfg, "placar"),
    );
    if (rodape) linhas.push("", rodape);
  }
  return linhas.join("\n");
}

function responderResenha(grupo, cfg) {
  const frase = sortearFraseComando(
    `${grupo.id}:resenha`,
    obterRodapesComando(cfg, "resenha"),
  );
  return [`🎙️ *Resenha de vestiário — ${grupo.nome}*`, "", frase].join("\n");
}

async function responderApp(supabase, grupo, cfg, urlLimpa) {
  try {
    const { data, error } = await supabase
      .from("configuracoes_sistema")
      .select("valor")
      .eq("chave", "bot_comando_app_mensagem")
      .maybeSingle();

    if (!error && typeof data?.valor === "string" && data.valor.trim()) {
      let texto = data.valor.trim().replaceAll("{grupo}", grupo.nome);
      if (urlLimpa) {
        texto = texto
          .replaceAll("{url}", urlLimpa)
          .replaceAll("APP_URL", urlLimpa);
      } else {
        texto = texto
          .replace(/\n*🔗?\s*(?:\{url\}|APP_URL)\s*/g, "")
          .trim();
      }
      return texto;
    }
  } catch {
    // Fallback para a mensagem padrão em caso de erro transitório
  }

  const boleiro = ehPlanoBoleiro(cfg);
  return [
    `📲 *Peneira-FC — ${grupo.nome}*`,
    "",
    boleiro
      ? "Chega de perder vaga no papo do grupo ou ficar caçando chave Pix na conversa! No app você resolve tudo em segundos:"
      : "Acesse o app oficial do grupo para acompanhar tudo em um só lugar:",
    "",
    "• *Lista da semana* — confirma ou sai da vaga em 1 toque",
    "• *Pix e comprovante* — paga e acompanha sua aprovação sem estresse",
    "• *Times sorteados* — escalação equilibrada na palma da mão",
    "• *Partidas e ranking* — placar ao vivo, artilharia, garçons e resenha",
    "",
    boleiro
      ? "💡 _Dica de vestiário:_ abre o link abaixo no celular e salva na *Tela Inicial* pra usar igual app instalado (e ativar as notificações)!"
      : "💡 _Dica:_ abra no navegador do celular e adicione à *Tela Inicial* para acessar como aplicativo.",
  ].join("\n");
}

function responderAjuda(grupo, cfg) {
  const boleiro = ehPlanoBoleiro(cfg);
  const { aceitaPix } = obterFormasPagamentoGrupo(cfg);
  return [
    boleiro
      ? `🤖 *Manual do Boleiro — ${grupo.nome}*`
      : `🤖 *Comandos do bot — ${grupo.nome}*`,
    "",
    "• *!app* — apresentação e link oficial do Peneira-FC",
    "• *!lista* — ver titulares, suplentes e vagas",
    "• *!times* — ver times sorteados da partida",
    ...(aceitaPix
      ? [
          "• *!pix* — ver chave Pix e valor",
          "• *!pendentes* ou *!caloteiros* — ver quem falta pagar",
        ]
      : []),
    "• *!local* ou *!horario* — ver local, mapa e horário",
    "• *!clima* — ver previsão do tempo no horário do jogo",
    "• *!artilheiro* — top 5 artilheiros da temporada",
    "• *!garcom* — top 5 em assistências da temporada",
    "• *!paredao* — ranking dos goleiros da temporada",
    "• *!ranking* — classificação geral da temporada",
    "• *!fregues* — zoar o lanterna e maior atropelo da rodada",
    "• *!placar* — placares da última rodada encerrada",
    "• *!resenha* — frase aleatória de vestiário",
    "• *!ajuda* — mostrar esta lista de comandos",
    ...(boleiro
      ? ["", "🟨 _Usa com moderação, senão toma cartão amarelo do anti-spam!_"]
      : []),
  ].join("\n");
}

/**
 * Processa um comando recebido em um grupo do WhatsApp.
 * Só responde se o comando vier do grupo oficial configurado, com bot e comandos ativos,
 * respeitando cooldown anti-spam de 10s por comando.
 */
export async function tratarComandoGrupo({
  supabase,
  instancia,
  grupoJid,
  textoMensagem,
  appUrl,
}) {
  if (!grupoJid || !grupoJid.endsWith("@g.us")) return null;

  const comando = normalizarComando(textoMensagem);
  if (!comando) return null;

  const agora = Date.now();

  // 1. Cooldown anti-spam por (instancia, comando): 60s para o mesmo comando
  const chaveCooldown = `${instancia}:${comando}`;
  const ultimoComando = ultimoUsoComando.get(chaveCooldown) ?? 0;
  if (agora - ultimoComando < COOLDOWN_COMANDO_MS) {
    return null;
  }

  // 2. Cooldown global no grupo: 10s entre quaisquer comandos diferentes
  const ultimoGrupo = ultimoUsoGrupo.get(instancia) ?? 0;
  if (agora - ultimoGrupo < COOLDOWN_GLOBAL_GRUPO_MS) {
    return null;
  }

  // 3. Limite de rajada: no máximo 6 respostas a cada 5 minutos por grupo
  const historicoAtual = (historicoRespostasGrupo.get(instancia) ?? []).filter(
    (ts) => agora - ts < JANELA_LIMITE_MS,
  );
  if (historicoAtual.length >= MAX_RESPOSTAS_POR_JANELA) {
    historicoRespostasGrupo.set(instancia, historicoAtual);
    return null;
  }

  const { data: grupo, error } = await supabase
    .from("grupos")
    .select("id, nome, fuso, config")
    .eq("id", instancia)
    .maybeSingle();

  if (error || !grupo) return null;

  const cfg =
    grupo.config &&
    typeof grupo.config === "object" &&
    !Array.isArray(grupo.config)
      ? grupo.config
      : {};

  // Plano Free não usa bot no WhatsApp
  if (cfg.plano === "free") return null;

  // Só responde se o bot estiver ativo, comandos ligados e a mensagem for do grupo configurado
  if (!cfg.whatsapp_bot_ativo) return null;
  if (cfg.whatsapp_comandos_ativos === false) return null;
  if (String(cfg.whatsapp_grupo_jid || "").trim() !== grupoJid) return null;

  ultimoUsoComando.set(chaveCooldown, agora);
  ultimoUsoGrupo.set(instancia, agora);
  historicoRespostasGrupo.set(instancia, [...historicoAtual, agora]);

  const urlLimpa = String(appUrl || "").replace(/\/+$/, "");

  let resposta = null;
  switch (comando) {
    case "lista":
      resposta = await responderLista(supabase, grupo, cfg, urlLimpa);
      break;
    case "times":
      resposta = await responderTimes(supabase, grupo, cfg, urlLimpa);
      break;
    case "pix":
      resposta = await responderPix(supabase, grupo, cfg, urlLimpa);
      break;
    case "pendentes":
      resposta = await responderPendentes(supabase, grupo, cfg);
      break;
    case "local":
      resposta = await responderLocal(supabase, grupo, cfg);
      break;
    case "clima":
      resposta = await responderClima(supabase, grupo, cfg);
      break;
    case "artilheiro":
      resposta = await responderArtilheiro(supabase, grupo, cfg);
      break;
    case "garcom":
      resposta = await responderGarcom(supabase, grupo, cfg);
      break;
    case "paredao":
      resposta = await responderParedao(supabase, grupo, cfg);
      break;
    case "ranking":
      resposta = await responderRanking(supabase, grupo, cfg);
      break;
    case "fregues":
      resposta = await responderFregues(supabase, grupo, cfg);
      break;
    case "placar":
      resposta = await responderPlacar(supabase, grupo, cfg);
      break;
    case "resenha":
      resposta = responderResenha(grupo, cfg);
      break;
    case "app":
      resposta = await responderApp(supabase, grupo, cfg, urlLimpa);
      break;
    case "ajuda":
      resposta = responderAjuda(grupo, cfg);
      break;
    default:
      return null;
  }

  if (resposta && urlLimpa && !resposta.includes(urlLimpa)) {
    return `${resposta}\n\n🔗 ${urlLimpa}`;
  }
  return resposta;
}
