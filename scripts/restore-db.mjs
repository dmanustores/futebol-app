/**
 * Restauração verificada a partir de arquivo `.json.gz` gerado por `scripts/backup-db.mjs`.
 *
 * Uso (dry-run seguro por padrão — valida integridade e contagens sem gravar):
 *   npm run restore:db -- backups/backup-YYYY-MM-DD-HH-MM-SS.json.gz
 *
 * Para aplicar de fato no banco:
 *   npm run restore:db -- backups/backup-YYYY-MM-DD-HH-MM-SS.json.gz --confirm
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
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

const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const confirmar = process.argv.includes("--confirm");
const arquivoBackup = args[0];

if (!arquivoBackup || !existsSync(arquivoBackup)) {
  console.error(
    "Informe um arquivo .json.gz válido. Ex.: npm run restore:db -- backups/backup-....json.gz",
  );
  process.exit(1);
}

const bruto = gunzipSync(readFileSync(arquivoBackup)).toString("utf8");
const pacote = JSON.parse(bruto);

if (!pacote?.metadata?.sha256 || !pacote?.dados || !Array.isArray(pacote.metadata.tabelas)) {
  console.error("Arquivo de backup inválido ou corrompido.");
  process.exit(1);
}

const shaCalculado = createHash("sha256")
  .update(JSON.stringify(pacote.dados))
  .digest("hex");

if (shaCalculado !== pacote.metadata.sha256) {
  console.error(
    `Falha de integridade (SHA-256 divergente). Esperado ${pacote.metadata.sha256}, obtido ${shaCalculado}.`,
  );
  process.exit(1);
}

console.log(`Integridade OK (SHA-256: ${shaCalculado})`);
console.log(`Criado em: ${pacote.metadata.criadoEm}`);
for (const tabela of pacote.metadata.tabelas) {
  const qtd = Array.isArray(pacote.dados[tabela]) ? pacote.dados[tabela].length : 0;
  console.log(`  - ${tabela}: ${qtd} registro(s)`);
}

if (!confirmar) {
  console.log("\nModo dry-run: nenhuma alteração foi gravada no banco.");
  console.log("Adicione --confirm ao comando para aplicar a restauração.");
  process.exit(0);
}

const url = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY para restaurar.");
  process.exit(1);
}

const db = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const LOTE = 200;

for (const tabela of pacote.metadata.tabelas) {
  const rows = pacote.dados[tabela];
  if (!Array.isArray(rows) || rows.length === 0) continue;

  for (let i = 0; i < rows.length; i += LOTE) {
    const fatia = rows.slice(i, i + LOTE);
    const { error } = await db.from(tabela).upsert(fatia, { ignoreDuplicates: false });
    if (error) {
      console.error(`Erro ao restaurar tabela "${tabela}" (lote ${i}): ${error.message}`);
      process.exit(1);
    }
  }
  console.log(`[RESTAURADO] ${tabela}: ${rows.length} registro(s)`);
}

console.log("\nRestauração concluída com sucesso.");
