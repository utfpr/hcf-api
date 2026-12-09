# HCF API

API HTTP do sistema do **Herbário da UTFPR (HCF)**. Ela atende o painel web de gestão do acervo (tombos, taxonomia, coletores, remessas, relatórios, etiquetas RFID) e o aplicativo de campo usado nas expedições de coleta (expedições, eventos, evidências e lembretes, com suporte a sincronização offline).

> Em desenvolvimento, o painel web roda em `http://localhost:5173` (`PAINEL_BASE_URL`).

## Sumário

- [Visão geral](#visão-geral)
- [Stack](#stack)
- [Pré-requisitos](#pré-requisitos)
- [Começando rápido](#começando-rápido)
- [Variáveis de ambiente](#variáveis-de-ambiente)
- [Banco de dados](#banco-de-dados)
- [Execução](#execução)
- [Documentação da API (Swagger)](#documentação-da-api-swagger)
- [Arquitetura](#arquitetura)
- [Estrutura de pastas](#estrutura-de-pastas)
- [Autenticação e permissões](#autenticação-e-permissões)
- [Endpoints](#endpoints)
- [Migrations](#migrations)
- [Como adicionar uma rota na API v1](#como-adicionar-uma-rota-na-api-v1)
- [Scripts](#scripts)
- [Testes](#testes)
- [Qualidade de código e CI](#qualidade-de-código-e-ci)
- [Build e deploy](#build-e-deploy)
- [Serviços e integrações auxiliares](#serviços-e-integrações-auxiliares)
- [Como contribuir](#como-contribuir)
- [Problemas comuns](#problemas-comuns)

## Visão geral

O projeto convive com duas gerações de código:

| | **API v1** (atual) | **API legada** |
| --- | --- | --- |
| Prefixo | `/api/v1/...` e `/api/auth/...` | `/api/...` (sem `/v1`) |
| Linguagem | TypeScript | JavaScript (ES modules transpilados pelo `tsx`/esbuild) |
| Organização | Camadas: `application` → `domain` → `infrastructure` | `routes` → `controllers` → `models` |
| Acesso a dados | Knex (adapters por coleção) | Sequelize 4 (models) e Knex pontual |
| Validação | No controller e nas entidades de domínio | `express-validator` (`src/validators/`) |
| Autorização | CASL (`authorize(action, resource)`) | `tokens-middleware` por tipo de usuário |
| Documentação | `src/application/openapi/` | comentários `@swagger` em `src/routes/*.js` |

Funcionalidades novas devem ser feitas na **API v1**. A API legada é mantida enquanto o painel ainda depende dela, e os recursos vêm sendo migrados aos poucos (ex.: solos, relevos, vegetações, fases sucessionais e locais de coleta já existem nas duas).

## Stack

- **Runtime:** Node.js 22 (`lts/jod`), executado com [`tsx`](https://tsx.is/) em desenvolvimento e empacotado com **esbuild** para produção
- **HTTP:** Express 5, Helmet, CORS, Morgan, Multer (uploads), `express-rate-limit` / `rate-limiter-flexible`
- **Banco:** PostgreSQL 18 + **PostGIS** (polígonos de cidades e coordenadas), via Knex 3 e Sequelize 4
- **Auth:** JWT (`jsonwebtoken`, HS256), refresh token opaco persistido em banco, permissões com regras no estilo CASL
- **Relatórios:** componentes React (`.tsx`) renderizados em HTML e convertidos para PDF com **Puppeteer** (Google Chrome)
- **E-mail:** Nodemailer (SMTP) para redefinição de senha
- **Docs:** `swagger-ui-express` + `swagger-jsdoc`
- **Testes:** Vitest (unitários e integração) + Supertest
- **Qualidade:** TypeScript (`tsc --noEmit`), ESLint 9 com `@stylistic`, Husky

## Pré-requisitos

- [Node.js 22](https://nodejs.org/) (`.nvmrc` aponta para `lts/jod`; com nvm: `nvm use`)
- [Yarn](https://yarnpkg.com/) **Classic** (v1) — o repositório usa `yarn.lock`; não use npm/pnpm para instalar
- [Docker](https://docs.docker.com/get-docker/) com Compose V2 (`docker compose`)
- Git
- Um cliente para restaurar o dump: [DBeaver](https://dbeaver.io/) ou `psql`

## Começando rápido

```shell
git clone https://github.com/utfpr/hcf-api.git
cd hcf-api
nvm use                      # Node 22
cp .env.example .env         # ajuste se precisar
yarn install                 # também instala os hooks do Husky
docker compose up -d postgres
# restaure o dump de desenvolvimento (veja "Banco de dados")
yarn migration:apply         # aplica migrations pendentes
yarn start
```

Depois abra <http://localhost:3000/health> (deve responder `{ "status": "OK" }`) e <http://localhost:3000/api/docs>.

## Variáveis de ambiente

Copie o arquivo de exemplo:

```shell
cp .env.example .env
```

Os nomes e os valores padrão locais estão em `.env.example`. Ajuste o `.env` se precisar. **Não commite segredos** — o `.gitignore` já ignora qualquer `*.env*` exceto o `.env.example`.

| Grupo | Variáveis | Uso |
| --- | --- | --- |
| Runtime | `TZ`, `PORT`, `NODE_ENV`, `STORAGE_PATH` | Fuso (use `UTC`), porta HTTP (padrão `3000`), ambiente e pasta de arquivos enviados (padrão `./uploads`). Com `NODE_ENV=production` a API sobe em modo cluster (um worker por CPU). |
| CORS | `CORS_ORIGINS`, `CORS_METHODS`, `CORS_ALLOWED_HEADERS` | Lista de origens separadas por vírgula (ex. `http://localhost:5173`). **`*` é rejeitado**, porque a API usa `credentials: true` para o cookie do refresh token. |
| Postgres (API) | `PG_DATABASE`, `PG_HOST`, `PG_PORT`, `PG_USERNAME`, `PG_PASSWORD` | Conexão usada pela aplicação. O `compose.yml` usa os mesmos valores para criar o container. |
| Postgres (migrations) | `PG_MIGRATION_USERNAME`, `PG_MIGRATION_PASSWORD` | Usuário com permissão de DDL usado por `migration:apply` e `seed:expedicoes`. Localmente pode ser o mesmo `postgres`. |
| Auth | `JWT_SECRET` | Segredo de assinatura dos access tokens. **Obrigatório** — sem ele a API não inicia. |
| E-mail | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Envio do e-mail de redefinição de senha. Com Gmail, use uma senha de app. |
| Captcha | `RECAPTCHA_SECRET_KEY` | Validação do reCAPTCHA em rotas públicas legadas (tombos, cidades, taxonomias — `src/utils/verify-recaptcha.js`). |
| Painel | `PAINEL_BASE_URL` | Usado para montar links enviados por e-mail (ex. redefinição de senha). |
| Evidências | `EVIDENCIA_MAX_FILE_SIZE_MB` | Tamanho máximo de upload de evidência (padrão `200`). |
| Transcrição (opcional) | `SPEECH_TO_TEXT_URL`, `SPEECH_TO_TEXT_CLIENT_ID`, `SPEECH_TO_TEXT_API_KEY`, `SPEECH_TO_TEXT_TIMEOUT_MS`, `SPEECH_TO_TEXT_MAX_UPLOAD_MB` | Gateway de transcrição de áudio das evidências. Sem configuração a API sobe normalmente e só as novas transcrições respondem `503`. Veja [`docs/transcricao-evidencias.md`](docs/transcricao-evidencias.md). |

## Banco de dados

O banco é **PostgreSQL 18 com PostGIS** (imagem `postgis/postgis:18-3.6`).

Peça um dump de desenvolvimento a alguém do time (não há dump neste repositório). Suba o PostgreSQL:

```shell
docker compose up -d postgres
```

Conecte com os valores de `PG_*` do `.env` (padrões do `.env.example`: host `127.0.0.1`, porta `5432`, usuário `postgres`, senha `masterkey`, banco `herbario_dev`).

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

Depois de restaurar, aplique as migrations que o dump ainda não tiver:

```shell
yarn migration:apply
```

### Seed de expedições

```shell
yarn seed:expedicoes
```

O comando cria três expedições, identificadas pelo prefixo `[SEED]` na descrição:

1. Expedição planejada, com rotas e participantes, sem eventos nem evidências.
2. Expedição com eventos `COLETA` (com ficha de campo) e `DIARIO`, sem evidências.
3. Expedição com eventos `COLETA` e `DIARIO` com evidências (imagens e áudio).

Os arquivos das evidências são gravados em `uploads/evidencias/` e ficam acessíveis em `/uploads/evidencias/<arquivo>`.

O comando é idempotente: cada execução remove e recria apenas os dados do seed. É necessário ter importado o dump de desenvolvimento antes de rodá-lo.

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

### Subindo tudo com Docker

O `compose.yml` também define a API (build do `Dockerfile`) e um nginx que serve a pasta `uploads/` na porta `8080`:

```shell
docker compose up --build
```

Nesse modo a API usa `PG_HOST=postgres` (nome do serviço na rede do Compose).

### Arquivos estáticos servidos pela API

| Caminho | Conteúdo |
| --- | --- |
| `/health` | Health check (usado pelo `HEALTHCHECK` da imagem) |
| `/uploads/...` | Arquivos de `STORAGE_PATH` (fotos de tombos, evidências) |
| `/images/...` | Mesmo conteúdo de `/uploads`. Em produção quem serve é o nginx (com redimensionamento em `/images/<arquivo>/resize?width=&height=`); localmente a API espelha esse caminho porque devolve URLs de evidência em `/images/...` |
| `/assets/...` | Assets dos relatórios (fontes, CSS, imagens) |
| `/reports/:fileName` | Pré-visualização dos templates de relatório (`GET`) e geração (`POST`) |

## Documentação da API (Swagger)

Com o servidor rodando, acesse <http://localhost:3000/api/docs>. O seletor no topo alterna entre:

| Definição | JSON | Fonte |
|-----------|------|-------|
| API v1 | `/api/docs/v1.json` | `src/application/openapi/` (schemas em `components.ts`, rotas em `paths/`) |
| API legada | `/api/docs/legado.json` | comentários `@swagger` em `src/routes/*.js` (definição base em `src/config/swagger-legado.json`) |

Para testar rotas autenticadas no Swagger: faça `POST /api/auth/login`, clique em **Authorize** e cole o `access_token`.

Ao criar ou alterar uma rota v1, atualize o arquivo correspondente em `src/application/openapi/paths/`. Na imagem de produção (sem `src/`), a especificação legada é gerada pelo `yarn build` em `dist/openapi-legado.json`.

## Arquitetura

### Inicialização

`src/application/index.ts` é o ponto de entrada:

1. Lê a configuração de CORS e cria a instância do Knex (`src/factory/KnexFactory.ts`).
2. Chama `createApp()` (`src/application/create-app.ts`), que registra, nesta ordem: Helmet, CORS (com credenciais), Morgan, `/health`, `/api/docs`, estáticos (`/assets`, `/uploads`, `/images`), `/reports`, **as rotas v1** e, por último, o **roteador legado** em `/api` e o middleware de erros legado.
3. Em `production` cria um worker por CPU com `node:cluster`; nos demais ambientes roda em processo único.

### Camadas da API v1

A API v1 segue uma arquitetura em camadas (estilo *ports & adapters*). Usando **Solo** como exemplo:

```text
HTTP ──▶ application/solo/index.ts            (rotas: método, path, middlewares, controller)
          └─▶ application/solo/CadastraSoloController.ts   (lê/valida a requisição, mapeia erro → status HTTP)
                └─▶ domain/solo/CadastraSoloUseCase.ts      (regra de negócio, sem Express nem SQL)
                      ├─▶ domain/solo/Solo.ts               (entidade + validações)
                      └─▶ domain/solo/SoloCollection.ts     (interface/porta de persistência)
                            ▲
                            └── infrastructure/SoloCollectionKnexAdapter.ts  (implementação com Knex)
```

Convenções importantes:

- **Sem exceções para fluxo de negócio.** Casos de uso e adapters devolvem `Either<Erro, Valor>` (`src/library/either/Either.ts`). O controller verifica `result.left()` e converte o erro de domínio em um `HttpError` (`BadRequestError`, `NotFoundError`, `ConflictError`, `ForbiddenError`, `UnprocessableEntityError`, `TooManyRequestsError`, `InternalServerError`…).
- **Erros de domínio** ficam em `src/domain/<recurso>/error/` (ex.: `SoloNomeDuplicadoError`, `SoloEmUsoError`).
- **Controllers** implementam `RequestHandler` (`src/library/http/Server.ts`) e retornam `{ statusCode, body }` ou um `HttpError`; o `ExpressApplication` (`src/infrastructure/ExpressApplication.ts`) cuida de serializar a resposta.
- **Envelope de erro** padronizado: `{ "error": { "type": "...", "message": "..." } }`.
- **Injeção de dependência manual:** cada `index.ts` monta adapter → use case → controller. Não há container de DI.
- **Idempotência offline:** criação de eventos, evidências e lembretes aceita `client_uuid`; reenviar a mesma requisição devolve o registro já existente em vez de duplicar (`src/application/parseClientUuid.ts`).
- **Alias de import:** `@/` aponta para `src/` (configurado no `tsconfig.json` e no `vitest.config.mts`).

### API legada

Em `src/routes/index.js` cada arquivo de rota recebe o `router` do Express e registra seus caminhos. As rotas chamam controllers em `src/controllers/`, que usam models Sequelize (`src/models/`), validators (`src/validators/`) e middlewares (`src/middlewares/` — filtros, paginação/listagem, ordenação, validação e tokens). Exceções HTTP ficam em `src/errors/`.

## Estrutura de pastas

```text
.
├── src/
│   ├── application/        # API v1: rotas, controllers, middlewares de auth/rate limit, OpenAPI
│   │   ├── <recurso>/      #   index.ts (rotas) + *Controller.ts
│   │   └── openapi/        #   especificação v1 e router do Swagger UI
│   ├── domain/             # Entidades, casos de uso, portas (Collections) e erros de domínio
│   ├── infrastructure/     # Adapters: Knex, disco (evidências), speech-to-text, JWT, logger, Express
│   ├── library/            # Núcleo genérico: Either, http (Router/Server/erros), auth (regras), logger
│   ├── factory/            # Fábricas singleton (Knex, tokens, collections)
│   ├── database/           # CLI de migrations, migrations e seeds
│   ├── routes/             # [legado] definição das rotas /api/*
│   ├── controllers/        # [legado] controllers
│   ├── models/             # [legado] models Sequelize
│   ├── validators/         # [legado] esquemas express-validator
│   ├── middlewares/        # [legado] auth por token, filtros, paginação, erros
│   ├── services/ helpers/ errors/ dtos/ resources/ views/   # [legado] apoio
│   ├── reports/            # Relatórios em React/TSX + geração de PDF (Puppeteer)
│   ├── herbarium/          # Integração com herbários virtuais (Reflora e speciesLink)
│   ├── config/             # Banco (Sequelize), diretórios, segurança, Swagger legado
│   └── utils/scripts/      # Scripts avulsos (sync de fotos, polígonos, coordenadas)
├── test/
│   ├── unit/               # Testes unitários (Vitest), espelham a estrutura de src/
│   └── integration/        # Testes de integração com Postgres real (+ setup/schema.sql)
├── docs/                   # Documentação complementar (ex.: transcrição de evidências)
├── caprover/               # Pre-deploy (migrations) e templates nginx do CapRover
├── ansible/                # Playbooks de provisionamento do servidor
├── script/                 # Serviços auxiliares: backup e sync do banco
├── splinker/               # Container do spLinker (publicação no speciesLink)
├── nginx/                  # nginx usado no compose local
├── public/                 # Logos e JS públicos
├── Dockerfile              # Imagem de produção (multi-stage, com Google Chrome)
├── compose.yml             # Postgres + API + nginx para desenvolvimento
├── compose.integration.yml # Postgres para testes de integração (porta 5433)
└── build.mjs               # Build com esbuild + geração do OpenAPI legado
```

## Autenticação e permissões

### Fluxo de sessão (API v1)

| Rota | O que faz |
| --- | --- |
| `POST /api/auth/login` | Recebe `{ "email", "senha" }`. Devolve `access_token` e `refresh_token` e define o cookie HTTP-only `refresh_token`. Protegida por rate limit: **5 falhas (401) por IP a cada 15 minutos**. |
| `POST /api/auth/refresh` | Troca o refresh token (cookie ou corpo `refresh_token`/`refreshToken`) por um novo par de tokens (rotação). |
| `POST /api/auth/logout` | Encerra a sessão e limpa o cookie. |
| `GET /api/auth/me` | Dados do usuário autenticado. |

- **Access token:** JWT HS256 assinado com `JWT_SECRET`, válido por **15 minutos**, enviado em `Authorization: Bearer <token>`. Ao expirar, a API responde `401` com `type: access_expired` e o cliente deve chamar `/api/auth/refresh`.
- **Refresh token:** opaco, persistido na tabela `usuarios_sessoes`, válido por **30 dias**. No navegador trafega no cookie `refresh_token` (`Path=/api/auth`, `HttpOnly`; em produção `SameSite=None; Secure`, em desenvolvimento `SameSite=Lax`). Apps móveis podem enviá-lo no corpo.
- **Compatibilidade:** o middleware `authorize` aceita também o token da API legada (`legacyFallback`), então o painel pode chamar rotas v1 com o token antigo durante a migração.

A API legada mantém seu login próprio em `POST /api/login` e as rotas de senha em `/api/usuarios/solicitar-redefinicao-senha` e `/api/usuarios/redefinir-senha`.

### Perfis

| ID | Perfil | Resumo |
| --- | --- | --- |
| 1 | Curador | Acesso total |
| 2 | Operador | Acesso total aos cadastros e expedições |
| 3 | Identificador | Leitura |
| 4 | Expedicionário | Cria eventos, evidências e lembretes nas expedições em que participa; só altera/exclui o que ele mesmo criou |

### Regras de permissão

As regras ficam em `src/library/auth/createRules.ts` e são aplicadas por rota com `authorize(acao, recurso)`:

- **Público (sem login):** leitura de `Pais`, `Estado`, `Vegetacao`, `FaseSucessional`, `Relevo`, `Reino` e `Familia`.
- **Qualquer usuário logado:** além do público, leitura de `UsuarioSessao`, `Expedicao`, `Evento`, `Evidencia` e `Lembrete`; leitura de `LocalColeta` para os quatro perfis.
- **Curador e Operador:** `create`/`update`/`delete` em fases sucessionais, vegetações, solos, relevos, locais de coleta, expedições, eventos, evidências e lembretes.
- **Expedicionário:** `create` em eventos, evidências e lembretes; `update`/`delete` apenas nos registros com `created_by` igual ao seu id. A participação na expedição é conferida pelo `AutorizaExpedicionarioMiddleware`.

Ações disponíveis: `read`, `create`, `update`, `delete`, `export`, `approve`. Para um novo recurso, adicione-o em `RESOURCES` e as regras correspondentes em `createRules`.

## Endpoints

A lista completa e sempre atualizada (com schemas de request/response) está no Swagger em `/api/docs`. Resumo:

### API v1 (`/api/v1`)

| Recurso | Rotas |
| --- | --- |
| Países e estados | `GET /paises`, `GET /paises/:paisSigla/estados` |
| Reinos | `GET /reinos`, `GET /reinos/:reinoId` |
| Famílias | `GET /familias`, `GET /familias/:familiaId` |
| Solos | `GET`, `POST /solos` · `GET`, `PUT`, `DELETE /solos/:soloId` |
| Relevos | `GET`, `POST /relevos` · `GET`, `PUT`, `DELETE /relevos/:relevoId` |
| Vegetações | `GET`, `POST /vegetacoes` · `GET`, `PUT`, `DELETE /vegetacoes/:vegetacaoId` |
| Fases sucessionais | `GET`, `POST /fases-sucessionais` · `GET`, `PUT`, `DELETE /fases-sucessionais/:faseSucessionalId` |
| Locais de coleta | `GET`, `POST /locais-coleta` · `GET`, `PUT`, `DELETE /locais-coleta/:localColetaId` |
| Expedições | `GET`, `POST /expedicoes` · `GET`, `PUT`, `DELETE /expedicoes/:expedicaoId` · `POST /expedicoes/:expedicaoId/participantes` · `DELETE /expedicoes/:expedicaoId/participantes/:usuarioId` · `PUT /expedicoes/:expedicaoId/rotas` |
| Eventos (coleta / diário) | `GET`, `POST /expedicoes/:expedicaoId/eventos` · `GET`, `PUT`, `DELETE /eventos/:eventoId` |
| Evidências (imagem / áudio) | `GET`, `POST /eventos/:eventoId/evidencias` (multipart) · `DELETE /evidencias/:evidenciaId` · `GET`, `POST`, `PATCH /evidencias/:id/transcricao` |
| Lembretes | `GET`, `POST /lembretes` · `GET`, `PUT`, `DELETE /lembretes/:lembreteId` · `GET`, `POST /lembretes/:lembreteId/evidencias` · `DELETE /lembretes/:lembreteId/evidencias/:evidenciaId` |

Mais as rotas de sessão em `/api/auth` (veja [Autenticação](#autenticação-e-permissões)).

### API legada (`/api`)

| Área | Principais caminhos |
| --- | --- |
| Tombos (exsicatas) | `/tombos`, `/tombos/:tombo_id`, `/fichas/tombos/...`, `/pontos*`, `/buscaHCF/:hcf`, `/tipos` |
| Taxonomia | `/familias/:id`, `/subfamilias`, `/generos`, `/especies`, `/subespecies`, `/variedades`, `/autores`, `/taxonomias` |
| Localização | `/paises`, `/estados`, `/cidades`, `/locais-coleta`, `/solos`, `/relevos`, `/vegetacoes`, `/fases-sucessionais` |
| Pessoas | `/usuarios`, `/login`, `/coletores`, `/identificadores`, `/coletores-predicao`, `/identificadores-predicao` |
| Herbários e remessas | `/herbarios`, `/remessas`, `/remessas-devolver` |
| Curadoria | `/pendencias`, `/uploads` |
| RFID | `/rfids`, `/rfids/listas_conferencias/...` (gravação, impressão, conferência e inventário) |
| Relatórios e análises | `/relatorio/...` (PDF), `/analise/temporal`, `/analise/tombo` |
| Integrações | `/darwincore`, `/reflora*`, `/specieslink*`, `/splinker` |

## Migrations

As migrations ficam em `src/database/migration/` e são executadas por uma CLI própria (`src/database/cli.ts`), que registra o que já rodou na tabela `migrations`.

Criar uma migration:

```shell
yarn migration:create nome_descritivo_da_mudanca
# gera src/database/migration/<AAAAMMDDHHmmss>_nome_descritivo_da_mudanca.ts
```

Cada arquivo exporta uma função `run`:

```ts
import { Knex } from 'knex'

export async function run(knex: Knex): Promise<void> {
  await knex.transaction(async trx => {
    const hasColumn = await trx.schema.hasColumn('minha_tabela', 'nova_coluna')
    if (!hasColumn) {
      await trx.schema.alterTable('minha_tabela', table => {
        table.text('nova_coluna').nullable()
      })
    }
  })
}
```

Aplicar as pendentes:

```shell
yarn migration:apply
```

Boas práticas:

- Escreva migrations **idempotentes** (`hasTable`/`hasColumn`, `IF NOT EXISTS`) e dentro de transação.
- Migrations que precisam de arquivos de apoio (ex.: CSV) usam uma pasta com o mesmo nome do arquivo.
- Usa as credenciais `PG_MIGRATION_*`, não as da aplicação.
- Em produção, o CapRover roda `node dist/database/cli.js migration:apply` no pre-deploy; se falhar, o deploy é abortado e o container anterior continua no ar (veja [`caprover/README.md`](caprover/README.md)).
- Se a mudança afeta tabelas usadas nos testes de integração, **regenere `test/integration/setup/schema.sql`** e commite junto.

## Como adicionar uma rota na API v1

Roteiro usando um recurso fictício `Exemplo`:

1. **Domínio** — em `src/domain/exemplo/`:
   - `Exemplo.ts`: entidade com `create()` que valida e retorna `Either`.
   - `ExemploCollection.ts`: interface com os métodos de persistência (`findById`, `create`…).
   - `CadastraExemploUseCase.ts`: caso de uso que recebe a collection por injeção.
   - `error/`: erros de domínio (ex.: `ExemploNaoEncontradoError`).
2. **Infraestrutura** — `src/infrastructure/ExemploCollectionKnexAdapter.ts` implementando a interface com Knex.
3. **Aplicação** — em `src/application/exemplo/`:
   - `CadastraExemploController.ts` implementando `RequestHandler`.
   - `index.ts` exportando `routes(knex): Route[]` com `method`, `path` (`/v1/exemplos`) e `handlers` (ex.: `authorize('create', 'Exemplo')` antes do controller).
4. **Registro** — importe e espalhe as rotas em `createApp()` (`src/application/create-app.ts`).
5. **Permissões** — adicione `Exemplo` em `RESOURCES` e as regras em `createRules` (`src/library/auth/createRules.ts`).
6. **Banco** — crie a migration (`yarn migration:create ...`) e atualize o `schema.sql` de teste.
7. **Documentação** — descreva a rota em `src/application/openapi/paths/` e os schemas em `components.ts`. Documente as classes e os métodos com TSDoc, como no resto da v1.
8. **Testes** — unitários em `test/unit/` (use case e controller) e de integração em `test/integration/exemplo/`.
9. Rode `yarn lint` e `yarn test` antes de abrir o PR.

## Scripts

| Comando | Função |
| --- | --- |
| `yarn start` | Servidor de desenvolvimento com watch |
| `yarn build` | Bundle de produção (`dist/`) com esbuild + OpenAPI legado |
| `yarn lint` | `tsc --noEmit` e ESLint em paralelo |
| `yarn tsc:check` / `yarn lint:eslint` | Cada verificação separada |
| `yarn test` | Todos os projetos Vitest |
| `yarn test:unit` / `yarn test:unit:watch` | Testes unitários |
| `yarn test:integration` / `yarn test:integration:watch` | Testes de integração (Postgres de teste) |
| `yarn test:coverage` | Cobertura dos testes unitários (saída em `coverage/`) |
| `yarn test:caprover` | Testes do script de pre-deploy do CapRover |
| `yarn migration:create <nome>` / `yarn migration:apply` | Cria e aplica migrations |
| `yarn seed:expedicoes` | Popula o banco local com expedições, eventos e evidências de teste |
| `yarn fotos:sync` | Sincroniza as fotos de tombos (`src/utils/scripts/sync_tombo_fotos.ts`) |
| `yarn audit` / `yarn audit:fix` | Auditoria de dependências |

O `yarn install` configura o Husky. O hook `pre-push` roda os testes unitários.

## Testes

**Unitários:** `yarn test:unit` — não precisa de Docker. Ficam em `test/unit/`, espelhando a estrutura de `src/`.

**Integração:** usam Supertest com o Express em processo e um PostgreSQL/PostGIS separado (porta **5433**, banco `herbario_test`, usuário `postgres`, senha `secret`). O schema vem de `test/integration/setup/schema.sql` na inicialização do container — a suíte **não** roda as migrations.

```shell
docker compose -f compose.integration.yml up -d
yarn test:integration
```

As variáveis do banco de teste são lidas de um arquivo `.env.test` na raiz (ignorado pelo git). Crie-o localmente:

```dotenv
PG_HOST=127.0.0.1
PG_PORT=5433
PG_DATABASE=herbario_test
PG_USERNAME=postgres
PG_PASSWORD=secret
JWT_SECRET=test-jwt-secret-for-auth-sessions
CORS_ORIGINS=http://localhost:5173
```

Regras para novos testes de integração (detalhes em [`test/integration/README.md`](test/integration/README.md)):

- Cada teste cria os próprios dados com um prefixo único e os remove em `finally`.
- Chame `knex.destroy()` no `afterAll`.
- Nunca use `TRUNCATE` dentro de um arquivo de teste (os arquivos rodam em paralelo).

## Qualidade de código e CI

- **Estilo:** ESLint 9 (`eslint.config.mjs`) com `@stylistic` e `import-helpers` para ordenar imports; `.editorconfig` define a indentação. Na v1 o padrão é TypeScript estrito, sem ponto e vírgula e com aspas simples.
- **Hooks:** `pre-push` roda `test:unit`.
- **GitHub Actions** (`.github/workflows/pull_request.yml`), em todo pull request:
  - `lint` — `yarn lint`
  - `unit-test` — `yarn test:coverage` (relatório publicado como artefato)
  - `integration-test` — Postgres/PostGIS como service + `schema.sql` + `yarn test:integration`
  - `build` — `yarn build`
  - `security` — varredura do Trivy no sistema de arquivos
- **Release** (`release.yml`): todo push na `master` cria uma tag e uma release com versão por data (`AAAA.M.D`, com sufixo `-N` se houver mais de uma no dia).

## Build e deploy

### Build

```shell
yarn build
```

O `build.mjs` limpa `dist/`, empacota `src/application/index` e todos os arquivos de `src/database/**` com esbuild (dependências ficam externas), copia assets (`.ejs`, `.html`, `.ttf`, `.css`, `.csv`) e gera `dist/openapi-legado.json`.

### Imagem Docker

O `Dockerfile` é multi-stage:

1. **build:** instala todas as dependências e roda `yarn build`.
2. **runtime:** `node:jod-slim` com **Google Chrome estável** (usado pelo Puppeteer nos relatórios em PDF), dependências de produção, `dist/`, `public/` e fontes dos relatórios. Roda como usuário sem privilégios `hcf_api` e tem `HEALTHCHECK` em `/health`.

```shell
docker build -t herbario-api .
docker run --env-file .env -p 3000:3000 herbario-api
```

### Produção

- Deploy no **CapRover**; o pre-deploy aplica as migrations antes de trocar o container ([`caprover/README.md`](caprover/README.md)). Os templates de nginx do CapRover estão em `caprover/nginx/`.
- O **nginx** serve os uploads em `/images` com redimensionamento sob demanda (`image_filter`).
- O provisionamento do servidor (usuários do Postgres, acessos somente leitura, pastas) é feito com **Ansible** ([`ansible/README.md`](ansible/README.md)).

## Serviços e integrações auxiliares

| Componente | Onde | Descrição |
| --- | --- | --- |
| Backup do banco | `script/database-backup/` | Container com cron que faz `pg_dump`, compacta e envia ao Google Drive via `rclone`, com retenção e alerta por e-mail. Veja o [README](script/database-backup/README.md). |
| Sync do banco | `script/database-sync/` | Faz `pg_dump` de um banco de origem (`SYNC_SOURCE_*`) e restaura num destino (`SYNC_DEST_*`), com `SYNC_EXCLUDE_TABLES` para pular tabelas. |
| spLinker | `splinker/` | Container que publica o acervo no **speciesLink** a partir de uma view do banco; execuções consultáveis em `/api/splinker`. |
| Reflora / speciesLink | `src/herbarium/` | Rotinas de comparação e atualização com herbários virtuais (origem em um TCC de 2019). Veja `src/herbarium/LEIAME.md`. |
| Darwin Core | `/api/darwincore` | Exportação do acervo no padrão Darwin Core. |
| Relatórios PDF | `src/reports/` | Templates React (`templates/*.tsx`) renderizados e impressos com Puppeteer. Preview em `/reports/:fileName`. |
| Transcrição de áudio | `src/infrastructure/SpeechToTextAdapter.ts` | Transcreve evidências de áudio via gateway externo. Veja [`docs/transcricao-evidencias.md`](docs/transcricao-evidencias.md). |

## Como contribuir

1. Parta da branch **`development`** (branch padrão). A `master` é a de produção/release.
2. Crie uma branch descritiva: `feat/<assunto>`, `fix/<assunto>`, `docs/<assunto>` ou o id da tarefa (ex.: `HCF-API-583`).
3. Prefira mensagens no estilo Conventional Commits, em português: `feat: ...`, `fix: ...`, `docs: ...`, `refactor: ...`, `test: ...`.
4. Código novo vai na **API v1** (TypeScript, camadas, `Either`, testes e OpenAPI).
5. Antes do PR: `yarn lint`, `yarn test:unit` e, se mexeu em banco/rotas, `yarn test:integration`.
6. Abra o PR para `development` descrevendo a mudança, migrations envolvidas e como testar. O CI precisa passar.

## Problemas comuns

| Sintoma | Causa provável / solução |
| --- | --- |
| Erro ao subir dizendo que `*` não é aceito em CORS | `CORS_ORIGINS` não pode ser `*`; informe as origens explicitamente. |
| API não sobe com `JWT secret is not set` | Defina `JWT_SECRET` no `.env`. |
| `ECONNREFUSED 127.0.0.1:5432` | O Postgres não está de pé: `docker compose up -d postgres`. |
| Erros de coluna/tabela inexistente | Rode `yarn migration:apply` depois de restaurar o dump. |
| Login devolve `429` | Rate limit de 5 falhas a cada 15 minutos por IP; espere ou reinicie a API em desenvolvimento (o limitador é em memória). |
| Cookie de refresh não é enviado pelo navegador | A origem do painel precisa estar em `CORS_ORIGINS` e a requisição precisa usar `credentials: 'include'`. |
| Testes de integração não conectam | Suba `compose.integration.yml` (porta 5433) e confira o `.env.test`. |
| Relatórios em PDF falham localmente | O Puppeteer precisa de um Chrome/Chromium disponível; na imagem Docker ele já vem instalado. |
| Transcrição responde `503` | `SPEECH_TO_TEXT_*` não configurado (comportamento esperado em desenvolvimento). |

## Licença

MIT — veja o campo `license` do `package.json`.