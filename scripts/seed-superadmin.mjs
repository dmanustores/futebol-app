import { existsSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import bcrypt from "bcryptjs";
import { createClient } from "@supabase/supabase-js";

if (existsSync(".env.local") && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(".env.local");
}

const supabaseUrl = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceKey) {
  console.error(
    "Erro: SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY precisam estar definidos em .env.local.",
  );
  process.exit(1);
}

const rl = createInterface({ input, output });

async function main() {
  try {
    const nome = (
      process.env.SEED_NOME || (await rl.question("Nome do superadmin: "))
    ).trim();
    const telefoneBruto = (
      process.env.SEED_TELEFONE ||
      (await rl.question("Telefone (WhatsApp com DDD, somente numeros): "))
    ).trim();
    const senha = (
      process.env.SEED_SENHA ||
      (await rl.question("Senha (minimo 6 caracteres): "))
    ).trim();

    const telefone = telefoneBruto.replace(/\D/g, "");

    if (nome.length < 2) {
      throw new Error("Nome inválido.");
    }
    if (telefone.length < 10 || telefone.length > 13) {
      throw new Error("Telefone inválido (informe com DDD, 10 a 13 dígitos).");
    }
    if (senha.length < 6) {
      throw new Error("A senha deve ter pelo menos 6 caracteres.");
    }

    const senhaHash = await bcrypt.hash(senha, 10);
    const db = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: existente } = await db
      .from("usuarios")
      .select("id")
      .eq("telefone", telefone)
      .maybeSingle();

    if (existente) {
      const { error } = await db
        .from("usuarios")
        .update({
          nome,
          senha_hash: senhaHash,
          senha_temporaria: false,
          status: "ativo",
          is_superadmin: true,
        })
        .eq("id", existente.id);

      if (error) throw new Error(error.message);
      console.log(`Superadmin atualizado com sucesso (telefone: ${telefone}).`);
    } else {
      const { error } = await db.from("usuarios").insert({
        nome,
        telefone,
        senha_hash: senhaHash,
        senha_temporaria: false,
        status: "ativo",
        is_superadmin: true,
      });

      if (error) throw new Error(error.message);
      console.log(`Superadmin criado com sucesso (telefone: ${telefone}).`);
    }
  } finally {
    rl.close();
  }
}

main().catch((err) => {
  console.error("Falha no seed:", err.message);
  process.exit(1);
});
