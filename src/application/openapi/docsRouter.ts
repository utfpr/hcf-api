import express from 'express'
import swaggerUi from 'swagger-ui-express'

import { createOpenApiV1 } from '.'
import { createLegacySpec } from '../../config/swagger'

/** Prefixo onde a documentação é montada (relativo à raiz do servidor). */
export const DOCS_PATH = '/api/docs'

/**
 * Cria o roteador da documentação interativa (Swagger UI).
 *
 * - `GET /api/docs` — Swagger UI com seletor entre a API v1 e a API legada.
 * - `GET /api/docs/v1.json` — especificação OpenAPI da API v1.
 * - `GET /api/docs/legado.json` — especificação OpenAPI das rotas legadas.
 *
 * @returns Roteador Express pronto para ser montado em {@link DOCS_PATH}.
 */
export function createDocsRouter(): express.Router {
  const v1 = createOpenApiV1()
  const legado = createLegacySpec() as Record<string, unknown>
  const options: swaggerUi.SwaggerUiOptions = {
    customSiteTitle: 'API Herbário UTFPR — Documentação',
    explorer: true,
    // `swaggerUrl` precisa ser definido: sem ele o serveFiles injeta `{}` como URL inicial
    swaggerUrl: `${DOCS_PATH}/v1.json`,
    swaggerOptions: {
      urls: [{ url: `${DOCS_PATH}/v1.json`, name: 'API v1' }, { url: `${DOCS_PATH}/legado.json`, name: 'API legada' }],
      'urls.primaryName': 'API v1',
      persistAuthorization: true,
      displayRequestDuration: true,
      docExpansion: 'none',
      filter: true
    }
  }

  const router = express.Router()
  router.get('/v1.json', (_request, response) => {
    response.json(v1)
  })
  router.get('/legado.json', (_request, response) => {
    response.json(legado)
  })
  router.use('/', swaggerUi.serveFiles(undefined, options), swaggerUi.setup(undefined, options))

  return router
}
