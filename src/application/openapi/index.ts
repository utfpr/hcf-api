import {
  responses, schemas, securitySchemes
} from './components'
import { type OpenApiObject } from './helpers'
import { cadastrosPaths } from './paths/cadastros'
import {
  eventoPaths, evidenciaPaths, expedicaoPaths, lembretePaths
} from './paths/campo'
import {
  authPaths, localColetaPaths, localizacaoPaths, taxonomiaPaths
} from './paths/consultas'

const description = `
API do **Herbário da UTFPR (HCF)** — versão 1.

## Autenticação
1. Faça login em \`POST /auth/login\` com e-mail e senha.
2. Clique em **Authorize** e cole o \`access_token\` recebido.
3. O access token vale **15 minutos**. Ao receber \`401\` com \`type: access_expired\`, chame \`POST /auth/refresh\` para obter um novo par de tokens.

Em navegadores, o refresh token trafega no cookie HTTP-only \`refresh_token\`; apps móveis podem enviá-lo no corpo.

## Perfis
| ID | Perfil | Resumo |
|----|--------|--------|
| 1 | Curador | Acesso total |
| 2 | Operador | Acesso total aos cadastros e expedições |
| 3 | Identificador | Leitura |
| 4 | Expedicionário | Registra eventos, evidências e lembretes nas expedições em que participa; só altera o que criou |

## Erros
Todos os erros seguem o envelope \`{ "error": { "type": "...", "message": "..." } }\` (schema \`Erro\`).

## Sincronização offline
Eventos, evidências e lembretes aceitam \`client_uuid\`: reenviar a mesma requisição com o mesmo UUID devolve o registro já criado em vez de duplicá-lo.

> A documentação das rotas legadas (\`/api/...\` sem \`/v1\`) está disponível no seletor **"API legada"**, no topo da página.
`.trim()

const tags: OpenApiObject[] = [
  { name: 'Autenticação', description: 'Login, renovação e encerramento de sessão (JWT + refresh token).' },
  { name: 'Países e Estados', description: 'Consulta de países e seus estados.' },
  { name: 'Reinos', description: 'Reinos taxonômicos.' },
  { name: 'Famílias', description: 'Famílias taxonômicas.' },
  { name: 'Solos', description: 'Tipos de solo usados nas fichas de coleta.' },
  { name: 'Relevos', description: 'Tipos de relevo usados nas fichas de coleta.' },
  { name: 'Vegetações', description: 'Tipos de vegetação usados nas fichas de coleta.' },
  { name: 'Fases Sucessionais', description: 'Fases sucessionais da vegetação.' },
  { name: 'Locais de Coleta', description: 'Locais onde as coletas são feitas, vinculados a uma cidade.' },
  { name: 'Expedições', description: 'Expedições de campo, participantes e rotas.' },
  { name: 'Eventos', description: 'Registros de diário e de coleta feitos durante uma expedição.' },
  { name: 'Evidências', description: 'Fotos, vídeos e áudios anexados aos eventos.' },
  { name: 'Transcrições', description: 'Transcrição automática (speech-to-text) e revisão dos áudios das evidências.' },
  { name: 'Lembretes', description: 'Lembretes de coleta e suas fotos.' }
]

/**
 * Monta a especificação OpenAPI 3.0 das rotas da API v1 (camada `application`).
 *
 * @returns Documento OpenAPI pronto para ser servido ao Swagger UI.
 */
export function createOpenApiV1(): OpenApiObject {
  return {
    openapi: '3.0.3',
    info: {
      title: 'API Herbário UTFPR — v1',
      version: '1.0.0',
      description
    },
    servers: [{ url: '/api', description: 'Servidor atual' }],
    tags,
    security: [{ BearerAuth: [] }],
    paths: {
      ...authPaths,
      ...localizacaoPaths,
      ...taxonomiaPaths,
      ...cadastrosPaths,
      ...localColetaPaths,
      ...expedicaoPaths,
      ...eventoPaths,
      ...evidenciaPaths,
      ...lembretePaths
    },
    components: {
      schemas,
      responses,
      securitySchemes
    }
  }
}
