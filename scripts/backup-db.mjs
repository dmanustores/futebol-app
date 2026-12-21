/**
 * Backup lógico completo das tabelas do Supabase (sem necessidade de Supabase Pro).
 *
 * Uso:
 *   npm run backup:db
 *   node scripts/backup-db.mjs --out backups/meu-backup.json.gz
 *
 * Requer SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no ambiente ou em .env.local.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { gzipSync } from "node:zlib";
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
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error("Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY para gerar o backup.");
  process.exit(1);
}

// Ordem topológica (tabelas pai antes das dependentes para restauração limpa)
const TABELAS_ORDEM = [
  "grupos",
  "usuarios",
  "membros",
  "sessoes",
  "login_tentativas",
  "jogos",
  "creditos_membros",
  "inscricoes",
  "advertencias",
  "pagamentos_pix_lotes",
  "pagamentos",
  "sorteios",
  "sorteio_alocacoes",
  "partidas",
  "partida_eventos",
  "avisos",
  "push_subscriptions",
  "caixa_meses",
  "caixa_movimentacoes",
  "estatisticas_rodada",
  "comunicados_sistema",
  "comunicados_lidos",
  "whatsapp_bot_sessoes",
  "feedbacks",
  "erros_sistema",
  "logs",
];

const db = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function exportarTabela(tabela) {
  const linhas = [];
  const tamanhoPagina = 1000;
  let inicio = 0;

  while (true) {
    const { data, error } = await db
      .from(tabela)
      .select("*")
      .range(inicio, inicio + tamanhoPagina - 1);

    if (error) {
      throw new Error(`Falha ao exportar tabela "${tabela}": ${error.message}`);
    }

    if (!data || data.length === 0) break;
    linhas.push(...data);
    if (data.length < tamanhoPagina) break;
    inicio += tamanhoPagina;
  }

  return linhas;
}

const outArgIdx = process.argv.indexOf("--out");
const agora = new Date();
const carimbo = agora
  .toISOString()
  .replace(/[:T]/g, "-")
  .slice(0, 19);
const caminhoSaida =
  outArgIdx >= 0 && process.argv[outArgIdx + 1]
    ? process.argv[outArgIdx + 1]
    : join(process.cwd(), "backups", `backup-${carimbo}.json.gz`);

const dados = {};
const contagens = {};

for (const tabela of TABELAS_ORDEM) {
  const rows = await exportarTabela(tabela);
  dados[tabela] = rows;
  contagens[tabela] = rows.length;
}

const jsonDados = JSON.stringify(dados);
const sha256 = createHash("sha256").update(jsonDados).digest("hex");

const pacote = {
  metadata: {
    versao: 1,
    criadoEm: agora.toISOString(),
    tabelas: TABELAS_ORDEM,
    contagens,
    sha256,
  },
  dados,
};

mkdirSync(dirname(caminhoSaida), { recursive: true });
const comprimido = gzipSync(Buffer.from(JSON.stringify(pacote), "utf8"));
writeFileSync(caminhoSaida, comprimido);

const totalLinhas = Object.values(contagens).reduce((acc, n) => acc + n, 0);
console.log(`Backup concluído: ${caminhoSaida}`);
console.log(`Tabelas: ${TABELAS_ORDEM.length} | Registros: ${totalLinhas} | SHA-256: ${sha256}`);
