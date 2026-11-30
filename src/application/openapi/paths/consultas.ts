import {
  arrayOf,
  errors,
  json,
  jsonBody,
  noContent,
  type OpenApiObject,
  optionalSecurity,
  orderParam,
  paginationParams,
  pathId,
  permission,
  publicSecurity,
  query,
  ref
} from '../helpers'

const AUTENTICADO = 'qualquer usuário autenticado.'
const CURADOR_OPERADOR = 'Curador ou Operador.'
const PUBLICA = permission('pública (o token é opcional).')

const refreshCookie = {
  'Set-Cookie': {
    description: 'Cookie HTTP-only `refresh_token` com o refresh token da sessão (`Path=/api/auth`; em produção `SameSite=None; Secure`).',
    schema: { type: 'string', example: 'refresh_token=b0f7c4e2...; Path=/api/auth; HttpOnly; SameSite=Lax' }
  }
}

const csrfHeader = {
  name: 'X-Requested-With',
  in: 'header',
  required: false,
  description: 'Obrigatório quando o refresh token vem apenas do cookie em uma requisição de navegador (proteção contra CSRF). Qualquer valor não vazio é aceito.',
  schema: { type: 'string', example: 'XMLHttpRequest' }
}

const sessaoExemplo = {
  access_token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
  refresh_token: 'b0f7c4e2...',
  token_type: 'Bearer',
  expires_in: 900,
  user: {
    id: 1, nome: 'Maria Curadora', email: 'curador@utfpr.edu.br', tipo_usuario_id: 1
  },
  rules: [{ action: 'read', resource: 'Pais' }, { action: 'create', resource: 'Expedicao' }]
}

export const authPaths: Record<string, OpenApiObject> = {
  '/auth/login': {
    post: {
      tags: ['Autenticação'],
      summary: 'Faz login',
      description: 'Valida e-mail e senha e abre uma sessão. Devolve o access token (15 min) e o refresh token, que também é gravado no cookie HTTP-only `refresh_token`.\n\nLimitado a **5 tentativas a cada 15 minutos por IP**.',
      operationId: 'login',
      security: publicSecurity,
      requestBody: jsonBody(ref('LoginInput'), { email: 'curador@utfpr.edu.br', senha: 'minhaSenha123' }),
      responses: {
        200: { ...json('Sessão criada.', ref('Sessao'), sessaoExemplo), headers: refreshCookie },
        ...errors(401, 429, 500)
      }
    }
  },
  '/auth/refresh': {
    post: {
      tags: ['Autenticação'],
      summary: 'Renova a sessão',
      description: 'Troca um refresh token válido por um novo par de tokens (rotação). O refresh token pode ir no corpo ou no cookie `refresh_token`.',
      operationId: 'refresh',
      security: publicSecurity,
      parameters: [csrfHeader],
      requestBody: { required: false, content: { 'application/json': { schema: ref('RefreshInput') } } },
      responses: {
        200: { ...json('Sessão renovada.', ref('Sessao'), sessaoExemplo), headers: refreshCookie },
        ...errors(401, 500)
      }
    }
  },
  '/auth/logout': {
    post: {
      tags: ['Autenticação'],
      summary: 'Encerra a sessão',
      description: 'Encerra a sessão atual (ou todas, com `all: true`) e limpa o cookie `refresh_token`. Aceita o refresh token no corpo/cookie e/ou o access token no cabeçalho `Authorization`.',
      operationId: 'logout',
      security: optionalSecurity,
      parameters: [csrfHeader],
      requestBody: { required: false, content: { 'application/json': { schema: ref('LogoutInput'), example: { all: false } } } },
      responses: {
        204: {
          description: 'Sessão encerrada.',
          headers: {
            'Set-Cookie': {
              description: 'Cookie `refresh_token` expirado (`Max-Age=0`).',
              schema: { type: 'string' }
            }
          }
        },
        ...errors(401, 500)
      }
    }
  },
  '/auth/me': {
    get: {
      tags: ['Autenticação'],
      summary: 'Dados do usuário logado',
      description: `Retorna o usuário autenticado e as regras de autorização (CASL) do seu perfil.${permission(AUTENTICADO)}`,
      operationId: 'me',
      responses: {
        200: json('Usuário autenticado.', ref('Me')),
        ...errors(401, 500)
      }
    }
  }
}

export const localizacaoPaths: Record<string, OpenApiObject> = {
  '/v1/paises': {
    get: {
      tags: ['Países e Estados'],
      summary: 'Lista países',
      description: `Retorna todos os países, com filtro opcional por nome.${PUBLICA}`,
      operationId: 'listaPaises',
      security: optionalSecurity,
      parameters: [query('nome', 'Filtra pelo nome do país (busca parcial).')],
      responses: {
        200: json('Lista de países.', arrayOf('Pais')),
        ...errors(500)
      }
    }
  },
  '/v1/paises/{paisSigla}/estados': {
    get: {
      tags: ['Países e Estados'],
      summary: 'Lista estados de um país',
      description: `Retorna os estados do país informado pela sigla.${PUBLICA}`,
      operationId: 'listaEstados',
      security: optionalSecurity,
      parameters: [
        {
          name: 'paisSigla',
          in: 'path',
          required: true,
          description: 'Sigla do país (ex.: `BRA`).',
          schema: { type: 'string', example: 'BRA' }
        }
      ],
      responses: {
        200: json('Lista de estados.', arrayOf('Estado')),
        ...errors(400, 500)
      }
    }
  }
}

export const taxonomiaPaths: Record<string, OpenApiObject> = {
  '/v1/reinos': {
    get: {
      tags: ['Reinos'],
      summary: 'Lista reinos',
      description: `Retorna os reinos taxonômicos.${PUBLICA}`,
      operationId: 'listaReinos',
      security: optionalSecurity,
      parameters: [query('nome', 'Filtra pelo nome do reino (busca parcial).'), orderParam(['id', 'nome'])],
      responses: {
        200: json('Lista de reinos.', arrayOf('Reino')),
        ...errors(400, 500)
      }
    }
  },
  '/v1/reinos/{reinoId}': {
    get: {
      tags: ['Reinos'],
      summary: 'Busca reino pelo ID',
      description: `Retorna um reino.${PUBLICA}`,
      operationId: 'buscaReino',
      security: optionalSecurity,
      parameters: [pathId('reinoId', 'ID do reino.')],
      responses: {
        200: json('Reino encontrado.', ref('Reino')),
        ...errors(400, 404, 500)
      }
    }
  },
  '/v1/familias': {
    get: {
      tags: ['Famílias'],
      summary: 'Lista famílias',
      description: `Retorna as famílias taxonômicas com o reino a que pertencem.${PUBLICA}`,
      operationId: 'listaFamilias',
      security: optionalSecurity,
      parameters: [
        query('nome', 'Filtra pelo nome da família (busca parcial).'),
        query('familia', 'Alias de `nome` (usado quando `nome` não é enviado).'),
        query('reino_id', 'Filtra pelo ID do reino.', { type: 'string', pattern: '^\\d+$' }),
        orderParam([
          'id',
          'nome',
          'reino'
        ])
      ],
      responses: {
        200: json('Lista de famílias.', arrayOf('Familia')),
        ...errors(400, 500)
      }
    }
  },
  '/v1/familias/{familiaId}': {
    get: {
      tags: ['Famílias'],
      summary: 'Busca família pelo ID',
      description: `Retorna uma família.${PUBLICA}`,
      operationId: 'buscaFamilia',
      security: optionalSecurity,
      parameters: [pathId('familiaId', 'ID da família.')],
      responses: {
        200: json('Família encontrada.', ref('Familia')),
        ...errors(400, 404, 500)
      }
    }
  }
}

const localColetaExemplo = {
  descricao: 'Parque Estadual Lago Azul',
  cidade_id: 4104303,
  fase_sucessional_id: 2
}

export const localColetaPaths: Record<string, OpenApiObject> = {
  '/v1/locais-coleta': {
    get: {
      tags: ['Locais de Coleta'],
      summary: 'Lista locais de coleta',
      description: `Lista paginada de locais de coleta com cidade, estado, país e fase sucessional. Os filtros de localização são exclusivos e têm prioridade \`cidade_id\` > \`estado_id\` > \`pais_id\`.${permission(AUTENTICADO)}`,
      operationId: 'listaLocaisColeta',
      parameters: [
        query('descricao', 'Filtra pela descrição (busca parcial).'),
        query('cidade_id', 'Filtra pela cidade.', { type: 'integer', minimum: 1 }),
        query('estado_id', 'Filtra pelo estado.', { type: 'integer', minimum: 1 }),
        query('pais_id', 'Filtra pelo país.', { type: 'integer', minimum: 1 }),
        orderParam(['id', 'descricao']),
        ...paginationParams,
        query('getAll', 'Quando `true`, ignora a paginação e devolve todos os registros (sem `metadados`).', { type: 'boolean', default: false })
      ],
      responses: {
        200: json('Locais de coleta.', ref('LocalColetaPagina')),
        ...errors(400, 401, 403, 500)
      }
    },
    post: {
      tags: ['Locais de Coleta'],
      summary: 'Cadastra local de coleta',
      description: `Cria um local de coleta. A descrição deve ser única dentro da cidade.${permission(CURADOR_OPERADOR)}`,
      operationId: 'cadastraLocalColeta',
      requestBody: jsonBody(ref('LocalColetaInput'), localColetaExemplo),
      responses: {
        201: json('Local de coleta criado.', ref('LocalColeta')),
        ...errors(400, 401, 403, 409, 500)
      }
    }
  },
  '/v1/locais-coleta/{localColetaId}': {
    parameters: [pathId('localColetaId', 'ID do local de coleta.')],
    get: {
      tags: ['Locais de Coleta'],
      summary: 'Busca local de coleta pelo ID',
      description: `Retorna o local com cidade, estado, país e fase sucessional.${permission(AUTENTICADO)}`,
      operationId: 'buscaLocalColeta',
      responses: {
        200: json('Local de coleta encontrado.', ref('LocalColeta')),
        ...errors(400, 401, 403, 404, 500)
      }
    },
    put: {
      tags: ['Locais de Coleta'],
      summary: 'Atualiza local de coleta',
      description: `Substitui descrição, cidade e fase sucessional do local.${permission(CURADOR_OPERADOR)}`,
      operationId: 'atualizaLocalColeta',
      requestBody: jsonBody(ref('LocalColetaInput'), localColetaExemplo),
      responses: {
        200: json('Local de coleta atualizado.', ref('LocalColeta')),
        ...errors(400, 401, 403, 404, 409, 500)
      }
    },
    delete: {
      tags: ['Locais de Coleta'],
      summary: 'Remove local de coleta',
      description: `Exclui o local. Devolve 409 se ele estiver em uso em tombos.${permission(CURADOR_OPERADOR)}`,
      operationId: 'removeLocalColeta',
      responses: {
        204: noContent('Local de coleta removido.'),
        ...errors(400, 401, 403, 404, 409, 500)
      }
    }
  }
}
