# Lista de Futebol

Sistema web (PWA) para organizar a lista semanal de futebol de um grupo: inscrição, suplentes, pagamento, sorteio de times e avisos. A especificação completa está em [docs/PRD.md](docs/PRD.md).

Stack: Next.js (App Router, TypeScript), Tailwind CSS, Zod e Supabase. Hospedagem na Vercel.

## Rodar localmente

Pré-requisitos: Node.js 20 ou superior e npm.

1. Instale as dependências:

   ```bash
   npm install
   ```

2. Copie o arquivo de exemplo de variáveis e preencha os valores:

   ```bash
   cp .env.example .env.local
   ```

   No Windows (PowerShell): `Copy-Item .env.example .env.local`

   | Variável | Onde obter |
   |---|---|
   | `SUPABASE_URL` | Supabase > Project Settings > API > Project URL |
   | `SUPABASE_SERVICE_ROLE_KEY` | Supabase > Project Settings > API > chave `service_role` (secreta) |
   | `CRON_SECRET` | Texto aleatório com pelo menos 16 caracteres (ex.: `openssl rand -hex 32`) |
   | `APP_URL` | `http://localhost:3000` localmente; a URL de produção na Vercel |
   | `FUSO` | `America/Sao_Paulo` (padrão) |

   > O arquivo `.env.local` nunca vai para o Git. Nunca use o prefixo `NEXT_PUBLIC_` para essas variáveis.

3. Rode o servidor de desenvolvimento:

   ```bash
   npm run dev
   ```

   Acesse http://localhost:3000.

4. Teste as rotas do sistema:

   ```bash
   # Conexão com o banco
   curl http://localhost:3000/api/health

   # Tick sem token (deve retornar 401)
   curl -i http://localhost:3000/api/tick

   # Tick com token (deve retornar 200)
   curl -i -H "Authorization: Bearer SEU_CRON_SECRET" http://localhost:3000/api/tick
   ```

Outros comandos: `npm run build` (build de produção) e `npm run lint` (verificação de código).

## Aplicar as migrações no Supabase

1. Abra o projeto no painel do Supabase.
2. Vá em **SQL Editor** > **New query**.
3. Execute as migrações em ordem numérica (`supabase/migrations/0001_base.sql`, `0002_auth_grupos.sql`, ...), copiando o conteúdo de cada arquivo, colando no editor e clicando em **Run**.
4. Confira em **Table Editor** se as tabelas foram criadas com RLS ativo.

## Criar o primeiro superadmin (seed)

Com o `.env.local` preenchido e a migração `0002_auth_grupos.sql` aplicada, rode:

```bash
npm run seed:superadmin
```

O script pergunta nome, telefone (WhatsApp com DDD) e senha, e cria (ou atualiza) o primeiro superadmin diretamente no Supabase.

## Variáveis de ambiente na Vercel

1. Abra o projeto na Vercel > **Settings** > **Environment Variables**.
2. Cadastre cada variável abaixo, marcando os ambientes **Production** e **Preview**:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY` (marque como **Sensitive**)
   - `CRON_SECRET` (marque como **Sensitive**)
   - `APP_URL` (em Production, a URL de produção; em Preview, pode usar a mesma ou a URL do preview)
   - `FUSO` = `America/Sao_Paulo`
3. Faça um novo deploy (**Deployments** > **Redeploy**) para que as variáveis passem a valer.
4. Teste em produção: `https://SEU-DOMINIO/api/health` deve responder `{"ok": true, "banco": "conectado"}`.

## Estrutura

- `app/`: páginas e rotas de API (`app/api/health`, `app/api/tick`).
- `src/server/`: código que roda só no servidor (`env.ts`, `db.ts`).
- `supabase/migrations/`: SQL versionado.
- `docs/PRD.md`: documento de requisitos.
