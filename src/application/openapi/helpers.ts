/**
 * Utilitários para montar a especificação OpenAPI 3.0 da API v1 sem repetir
 * os mesmos blocos (referências, parâmetros, respostas de erro) em cada rota.
 */

export type OpenApiObject = Record<string, unknown>

export type ErrorStatus = 400 | 401 | 403 | 404 | 409 | 415 | 422 | 429 | 500 | 502

const ERROR_RESPONSE_REF: Record<ErrorStatus, string> = {
  400: 'BadRequest',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'NotFound',
  409: 'Conflict',
  415: 'UnsupportedMediaType',
  422: 'UnprocessableEntity',
  429: 'TooManyRequests',
  500: 'InternalServerError',
  502: 'BadGateway'
}

/**
 * Cria uma referência a um schema de `components.schemas`.
 *
 * @param name Nome do schema.
 * @returns Objeto `$ref` do OpenAPI.
 */
export function ref(name: string): OpenApiObject {
  return { $ref: `#/components/schemas/${name}` }
}

/**
 * Cria um schema de array cujos itens referenciam um schema nomeado.
 *
 * @param name Nome do schema dos itens.
 * @returns Schema de array.
 */
export function arrayOf(name: string): OpenApiObject {
  return { type: 'array', items: ref(name) }
}

/**
 * Monta o corpo de uma resposta JSON.
 *
 * @param description Descrição da resposta.
 * @param schema Schema do corpo.
 * @param example Exemplo opcional do corpo.
 * @returns Objeto de resposta do OpenAPI.
 */
export function json(description: string, schema: OpenApiObject, example?: unknown): OpenApiObject {
  return {
    description,
    content: {
      'application/json': {
        schema,
        ...(example === undefined ? {} : { example })
      }
    }
  }
}

/**
 * Monta um `requestBody` JSON obrigatório.
 *
 * @param schema Schema do corpo.
 * @param example Exemplo opcional.
 * @returns Objeto `requestBody` do OpenAPI.
 */
export function jsonBody(schema: OpenApiObject, example?: unknown): OpenApiObject {
  return {
    required: true,
    content: {
      'application/json': {
        schema,
        ...(example === undefined ? {} : { example })
      }
    }
  }
}

/**
 * Resposta 204 sem corpo.
 *
 * @param description Descrição da resposta.
 * @returns Objeto de resposta do OpenAPI.
 */
export function noContent(description: string): OpenApiObject {
  return { description }
}

/**
 * Converte uma lista de status de erro nas respostas reutilizáveis de `components.responses`.
 *
 * @param statuses Status HTTP de erro que a rota pode devolver.
 * @returns Mapa status → `$ref` de resposta.
 */
export function errors(...statuses: ErrorStatus[]): Record<string, OpenApiObject> {
  return Object.fromEntries(statuses.map(status => [
    String(status),
    { $ref: `#/components/responses/${ERROR_RESPONSE_REF[status]}` }
  ]))
}

/**
 * Parâmetro de rota numérico (ID).
 *
 * @param name Nome do parâmetro na rota.
 * @param description Descrição do parâmetro.
 * @returns Objeto de parâmetro do OpenAPI.
 */
export function pathId(name: string, description: string): OpenApiObject {
  return {
    name,
    in: 'path',
    required: true,
    description,
    schema: {
      type: 'string', pattern: '^\\d+$', example: '1'
    }
  }
}

/**
 * Parâmetro de query opcional.
 *
 * @param name Nome do parâmetro.
 * @param description Descrição do parâmetro.
 * @param schema Schema do valor (padrão: string).
 * @returns Objeto de parâmetro do OpenAPI.
 */
export function query(name: string, description: string, schema: OpenApiObject = { type: 'string' }): OpenApiObject {
  return {
    name,
    in: 'query',
    required: false,
    description,
    schema
  }
}

/**
 * Parâmetro `order` no formato `coluna:direcao`.
 *
 * @param columns Colunas aceitas para ordenação.
 * @returns Objeto de parâmetro do OpenAPI.
 */
export function orderParam(columns: string[]): OpenApiObject {
  const values = columns.flatMap(column => [`${column}:asc`, `${column}:desc`])
  return query(
    'order',
    `Ordenação no formato \`coluna:direcao\`. Valores aceitos: ${values.map(value => `\`${value}\``).join(', ')}.`,
    { type: 'string', enum: values }
  )
}

/** Parâmetros de paginação padrão (`limite` e `pagina`). */
export const paginationParams: OpenApiObject[] = [
  query('limite', 'Quantidade de itens por página (padrão: 20).', {
    type: 'integer', minimum: 1, default: 20
  }),
  query('pagina', 'Número da página, começando em 1 (padrão: 1).', {
    type: 'integer', minimum: 1, default: 1
  })
]

/** Rota sem autenticação: o token é ignorado. */
export const publicSecurity: OpenApiObject[] = []

/** Rota pública cujo token é opcional (quando enviado, é validado). */
export const optionalSecurity: OpenApiObject[] = [{}, { BearerAuth: [] }]

/**
 * Texto padrão descrevendo a permissão exigida pela rota.
 *
 * @param text Quem pode acessar.
 * @returns Trecho markdown para a descrição da operação.
 */
export function permission(text: string): string {
  return `\n\n**Permissão:** ${text}`
}
