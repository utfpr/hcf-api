# HCF API

HTTP API do sistema do Herbário da UTFPR (HCF). O painel web usa, em desenvolvimento, `PAINEL_BASE_URL=http://localhost:5173`.

## Pré-requisitos

- [Node.js 22](https://nodejs.org/) (`.nvmrc` aponta para `lts/jod`; com nvm: `nvm use`)
- [Yarn](https://yarnpkg.com/) (Classic; o repositório usa `yarn.lock`)
- [Docker](https://docs.docker.com/get-docker/) com Compose V2 (`docker compose`)
- Git
- Um cliente para restaurar o dump: [DBeaver](https://dbeaver.io/) ou `psql`

## Variáveis de ambiente

Clone o repositório e copie o arquivo de ambiente:

```shell
cp .env.example .env
```

Os nomes e os valores padrão locais estão em `.env.example`. Ajuste o `.env` se precisar. Não commite segredos.

| Grupo | Variáveis | Uso local |
| --- | --- | --- |
| Runtime | `TZ`, `PORT`, `NODE_ENV`, `STORAGE_PATH` | Os padrões do exemplo bastam. |
| CORS | `CORS_ORIGINS`, `CORS_METHODS`, `CORS_ALLOWED_HEADERS` | Origem explícita do painel (ex. `http://localhost:5173`). `*` não é aceito. |
| Postgres | `PG_DATABASE`, `PG_HOST`, `PG_PORT`, `PG_USERNAME`, `PG_PASSWORD`, `PG_MIGRATION_USERNAME`, `PG_MIGRATION_PASSWORD` | O Compose usa `PG_DATABASE`, `PG_USERNAME`, `PG_PASSWORD` e `PG_PORT`. A API usa `PG_*`. |
| Auth, e-mail, captcha | `JWT_SECRET`, `SMTP_*`, `RECAPTCHA_SECRET_KEY` | Login, troca de senha e reCAPTCHA. |
| Painel | `PAINEL_BASE_URL` | Padrão local: `http://localhost:5173`. |

## Banco de dados

Peça um dump a um colega de time (não há dump neste repositório). Suba o PostgreSQL:

```shell
docker compose up postgres
```

Conecte com os valores de `PG_*` do `.env` (padrões de `.env.example`: host `127.0.0.1`, porta `5432`, usuário `postgres`, senha `masterkey`, banco `herbario_dev`).

Pode usar um cliente gráfico como o DBeaver (importe ou execute o dump na conexão) ou o terminal com `psql`.

Dump compactado (`.sql.gz`):

```shell
gunzip -c caminho/para/dump.sql.gz | \
  PGPASSWORD=masterkey psql \
    -h 127.0.0.1 \
    -p 5432 \
    -U postgres \
    -d herbario_dev
```

Dump em SQL puro:

```shell
PGPASSWORD=masterkey psql \
  -h 127.0.0.1 \
  -p 5432 \
  -U postgres \
  -d herbario_dev \
  -f caminho/para/dump.sql
```

### Seed de expedições

```shell
yarn seed:expedicoes
```

O comando cria três expedições, identificadas pelo prefixo `[SEED]` na descrição:

1. Expedição planejada, com rotas e participantes, sem eventos nem evidências.
2. Expedição com eventos `COLETA` (com ficha de campo) e `DIARIO`, sem evidências.
3. Expedição com eventos `COLETA` e `DIARIO` com evidências (imagens e áudio).

Os arquivos das evidências são gravados em `uploads/evidencias/`, e ficam acessíveis em `/uploads/evidencias/<arquivo>`.

O comando é idempotente: cada execução remove e recria apenas os dados do seed. É necessário ter importado o dump de desenvolvimento antes de rodar o comando.

## Execução

```shell
yarn install
yarn start
```

`yarn start` recarrega ao alterar arquivos (`tsx --watch --env-file=.env`). Saída esperada em desenvolvimento:

```txt
Using "development" environment
Master 18385 is running
Server is running on port 3000
```

Confira com `GET http://localhost:3000/health` (`{ "status": "OK" }`).

## Documentação da API (Swagger)

Com o servidor rodando, acesse <http://localhost:3000/api/docs>. O seletor no topo alterna entre:

| Definição | JSON | Fonte |
|-----------|------|-------|
| API v1 | `/api/docs/v1.json` | `src/application/openapi/` (schemas em `components.ts`, rotas em `paths/`) |
| API legada | `/api/docs/legado.json` | comentários `@swagger` em `src/routes/*.js` (definição base em `src/config/swagger-legado.json`) |

Ao criar ou alterar uma rota v1, atualize o arquivo correspondente em `src/application/openapi/paths/`. Na imagem de produção (sem `src/`), a especificação legada é gerada pelo `yarn build` em `dist/openapi-legado.json`.

## Scripts

| Comando | Função |
| --- | --- |
| `yarn start` | Servidor de desenvolvimento com watch |
| `yarn build` | Bundle de produção (`dist/`) |
| `yarn lint` | `tsc --noEmit` e ESLint |
| `yarn test` | Todos os projetos Vitest |
| `yarn test:unit` / `yarn test:unit:watch` | Testes unitários |
| `yarn test:integration` / `yarn test:integration:watch` | Testes de integração (Postgres de teste) |
| `yarn test:coverage` | Cobertura dos testes unitários |
| `yarn migration:create` / `yarn migration:apply` | Autores de mudança de schema (local). Em produção o CapRover aplica com `node dist/database/cli.js migration:apply` no pre-deploy; ver `caprover/README.md`. |
| `yarn seed:expedicoes` | Popula o banco local com expedições, eventos e evidências de teste |

O `yarn install` configura o Husky. O hook `pre-push` roda os testes unitários.

## Testes

**Unitários:** `yarn test:unit` — não precisa de Docker.

**Integração:** sobe um PostgreSQL separado (porta **5433**, banco `herbario_test`, credenciais iguais às de `.env.test`). O schema vem de `test/integration/setup/schema.sql` na inicialização do container.

```shell
docker compose -f compose.integration.yml up -d
yarn test:integration
```

Mais detalhes em `test/integration/README.md`.
