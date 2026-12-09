import {
  arrayOf,
  errors,
  json,
  jsonBody,
  noContent,
  type OpenApiObject,
  optionalSecurity,
  orderParam,
  pathId,
  permission,
  publicSecurity,
  query,
  ref
} from '../helpers'

const CURADOR_OPERADOR = 'Curador ou Operador.'

interface CadastroNomeado {
  tag: string
  basePath: string
  idParam: string
  schema: string
  /** Substantivo no singular, com artigo: "o solo", "a vegetação". */
  singular: string
  /** Substantivo no plural, com artigo: "os solos". */
  plural: string
  exemplo: string
  /** Leitura sem autenticação alguma (o token é ignorado). */
  leituraSemAuth?: boolean
}

/**
 * Gera as cinco operações (listar, buscar, cadastrar, renomear, remover) dos
 * cadastros auxiliares que só possuem `id` e `nome`.
 *
 * @param cadastro Configuração do recurso.
 * @returns Objeto `paths` do OpenAPI.
 */
function cadastroNomeado(cadastro: CadastroNomeado): Record<string, OpenApiObject> {
  const {
    tag, basePath, idParam, schema, singular, plural, exemplo
  } = cadastro
  const leituraSecurity = cadastro.leituraSemAuth ? publicSecurity : optionalSecurity
  const leituraPermissao = cadastro.leituraSemAuth
    ? permission('pública (não exige autenticação).')
    : permission('pública (o token é opcional).')
  const id = pathId(idParam, `ID d${singular}.`)

  return {
    [basePath]: {
      get: {
        tags: [tag],
        summary: `Lista ${plural}`,
        description: `Retorna todos os registros, com filtro opcional por nome e ordenação.${leituraPermissao}`,
        operationId: `lista${schema}`,
        security: leituraSecurity,
        parameters: [query('nome', 'Filtra pelo nome (busca parcial, sem diferenciar maiúsculas).'), orderParam(['id', 'nome'])],
        responses: {
          200: json('Lista de registros.', arrayOf(schema)),
          ...errors(400, 500)
        }
      },
      post: {
        tags: [tag],
        summary: `Cadastra ${singular.slice(2)}`,
        description: `Cria um novo registro. O nome é obrigatório e não pode repetir.${permission(CURADOR_OPERADOR)}`,
        operationId: `cadastra${schema}`,
        requestBody: jsonBody(ref('NomeInput'), { nome: exemplo }),
        responses: {
          201: json('Registro criado.', ref(schema)),
          ...errors(400, 401, 403, 409, 500)
        }
      }
    },
    [`${basePath}/{${idParam}}`]: {
      parameters: [id],
      get: {
        tags: [tag],
        summary: `Busca ${singular} pelo ID`,
        description: `Retorna um único registro.${leituraPermissao}`,
        operationId: `busca${schema}`,
        security: leituraSecurity,
        responses: {
          200: json('Registro encontrado.', ref(schema)),
          ...errors(400, 404, 500)
        }
      },
      put: {
        tags: [tag],
        summary: `Renomeia ${singular}`,
        description: `Altera o nome do registro. O novo nome não pode repetir o de outro registro.${permission(CURADOR_OPERADOR)}`,
        operationId: `renomeia${schema}`,
        requestBody: jsonBody(ref('NomeInput'), { nome: exemplo }),
        responses: {
          200: json('Registro atualizado.', ref(schema)),
          ...errors(400, 401, 403, 404, 409, 500)
        }
      },
      delete: {
        tags: [tag],
        summary: `Remove ${singular}`,
        description: `Exclui o registro. Devolve 409 se ele estiver em uso (ex.: vinculado a tombos).${permission(CURADOR_OPERADOR)}`,
        operationId: `remove${schema}`,
        responses: {
          204: noContent('Registro removido.'),
          ...errors(400, 401, 403, 404, 409, 500)
        }
      }
    }
  }
}

export const cadastrosPaths: Record<string, OpenApiObject> = {
  ...cadastroNomeado({
    tag: 'Solos',
    basePath: '/v1/solos',
    idParam: 'soloId',
    schema: 'Solo',
    singular: 'o solo',
    plural: 'os solos',
    exemplo: 'Latossolo',
    leituraSemAuth: true
  }),
  ...cadastroNomeado({
    tag: 'Relevos',
    basePath: '/v1/relevos',
    idParam: 'relevoId',
    schema: 'Relevo',
    singular: 'o relevo',
    plural: 'os relevos',
    exemplo: 'Ondulado'
  }),
  ...cadastroNomeado({
    tag: 'Vegetações',
    basePath: '/v1/vegetacoes',
    idParam: 'vegetacaoId',
    schema: 'Vegetacao',
    singular: 'a vegetação',
    plural: 'as vegetações',
    exemplo: 'Floresta Ombrófila Mista'
  }),
  ...cadastroNomeado({
    tag: 'Fases Sucessionais',
    basePath: '/v1/fases-sucessionais',
    idParam: 'faseSucessionalId',
    schema: 'FaseSucessional',
    singular: 'a fase sucessional',
    plural: 'as fases sucessionais',
    exemplo: 'Secundária inicial'
  })
}
