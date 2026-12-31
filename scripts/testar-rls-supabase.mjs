/**
 * Teste ativo de isolamento RLS direto no Supabase (usuário anônimo / chave anon
 * não pode ler dados de nenhum usuário ou tabela privada).
 *
 * Uso:
 *   node scripts/testar-rls-supabase.mjs
 *
 * Requer SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY (ou SUPABASE_ANON_KEY) no ambiente/.env.local.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

function carregarEnvLocal() {
  const envPath = join(process.cwd(), ".env.local");
  if (!existsSync(envPath)) return;
  const linhas = readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const linha of linhas) {
    const limpa = linha.trim();
    if (!limpa || limpa.startsWith("#")) continue;
    const idx = limpa.indexOf("=");
    if (idx <= 0) continue;
    const chave = limpa.slice(0, idx).trim();
    let valor = limpa.slice(idx + 1).trim();
    if (
      (valor.startsWith('"') && valor.endsWith('"')) ||
      (valor.startsWith("'") && valor.endsWith("'"))
    ) {
      valor = valor.slice(1, -1);
    }
    if (!process.env[chave]) process.env[chave] = valor;
  }
}

carregarEnvLocal();

const url = process.env.SUPABASE_URL;
const anonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  console.error(
    "Defina SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY (ou SUPABASE_ANON_KEY) para testar o RLS ativo.",
  );
  process.exit(1);
}

const TABELAS = [
  "grupos",
  "usuarios",
  "membros",
  "sessoes",
  "login_tentativas",
  "logs",
  "jogos",
  "inscricoes",
  "advertencias",
  "pagamentos",
  "pagamentos_pix_lotes",
  "sorteios",
  "sorteio_alocacoes",
  "avisos",
  "push_subscriptions",
  "caixa_meses",
  "caixa_movimentacoes",
  "partidas",
  "partida_eventos",
  "comunicados_sistema",
  "comunicados_lidos",
  "whatsapp_bot_sessoes",
  "creditos_membros",
  "feedbacks",
  "estatisticas_rodada",
  "erros_sistema",
  "rate_limits",
  "mensalidades_membros",
  "grupos_mercadopago",
  "pagamentos_mp",
  "configuracoes_sistema",
  "assinaturas_pagamentos",
];

const supabaseAnon = createClient(url, anonKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

let falhas = 0;

for (const tabela of TABELAS) {
  const { data, error } = await supabaseAnon.from(tabela).select("*").limit(5);
  if (error) {
    // 42501 / permission denied ou PGRST = bloqueio esperado
    console.log(`[OK] ${tabela}: acesso bloqueado (${error.code || error.message})`);
  } else if (Array.isArray(data) && data.length === 0) {
    console.log(`[OK] ${tabela}: 0 linhas visíveis via anon`);
  } else {
    console.error(
      `[FALHA] ${tabela}: retornou ${data?.length ?? "?"} linha(s) para chave anon!`,
    );
    falhas++;
  }
}

if (falhas > 0) {
  process.exit(1);
}

console.log(`\nRLS validado com sucesso em todas as ${TABELAS.length} tabelas.`);
