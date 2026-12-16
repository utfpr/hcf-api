import {
  arrayOf, type OpenApiObject, ref
} from './helpers'

const nullableString = { type: 'string', nullable: true }
const dateTime = { type: 'string', format: 'date-time' }
const auditoria: Record<string, OpenApiObject> = {
  created_at: { ...dateTime, description: 'Data de criação do registro.' },
  updated_at: { ...dateTime, description: 'Data da última alteração do registro.' },
  created_by: {
    type: 'integer', nullable: true, description: 'ID do usuário que criou o registro.'
  },
  updated_by: {
    type: 'integer', nullable: true, description: 'ID do usuário que alterou o registro por último.'
  }
}
const clientUuid = {
  type: 'string',
  format: 'uuid',
  nullable: true,
  description: 'Chave de idempotência gerada pelo app (sincronização offline). Reenvios com o mesmo UUID devolvem o registro já criado em vez de duplicá-lo. É `null` para registros criados pelo web.',
  example: '3f1c2a9e-8b7d-4c1e-9f0a-2b6d5e4c3a10'
}

function paginado(itens: OpenApiObject, description: string): OpenApiObject {
  return {
    type: 'object',
    description,
    required: [
      'itens',
      'total',
      'limite',
      'pagina'
    ],
    properties: {
      itens: { type: 'array', items: itens },
      total: {
        type: 'integer', description: 'Total de registros que atendem aos filtros.', example: 42
      },
      limite: {
        type: 'integer', description: 'Itens por página.', example: 20
      },
      pagina: {
        type: 'integer', description: 'Página atual.', example: 1
      }
    }
  }
}

function nomeado(description: string, idSchema: OpenApiObject, exemplo: string): OpenApiObject {
  return {
    type: 'object',
    description,
    required: ['id', 'nome'],
    properties: {
      id: idSchema,
      nome: { type: 'string', example: exemplo }
    }
  }
}

const bigintId = {
  type: 'string',
  pattern: '^\\d+$',
  description: 'Identificador (bigint serializado como string).',
  example: '1'
}

const camposFicha = [
  'familia',
  'nome_popular',
  'nome_cientifico',
  'municipio',
  'estado',
  'referencia_local',
  'tipo_vegetacao',
  'solo',
  'relevo',
  'substrato',
  'tronco_com_casca',
  'associacoes',
  'folhas',
  'habito',
  'frutos',
  'flores',
  'luminosidade'
]

const fichaExemplo: Record<string, string | null> = {
  familia: 'Myrtaceae',
  nome_popular: 'Pitangueira',
  nome_cientifico: 'Eugenia uniflora L.',
  municipio: 'Campo Mourão',
  estado: 'PR',
  referencia_local: 'Trilha principal, 200 m após a ponte',
  tipo_vegetacao: 'Floresta Estacional Semidecidual',
  solo: 'Latossolo',
  relevo: 'Ondulado',
  substrato: 'Terrícola',
  tronco_com_casca: 'Casca lisa, descamante',
  associacoes: null,
  folhas: 'Opostas, simples',
  habito: 'Arbusto',
  frutos: 'Baga vermelha',
  flores: 'Brancas, solitárias',
  luminosidade: 'Meia-sombra'
}

function fichaProperties(campos: string[]): Record<string, OpenApiObject> {
  return Object.fromEntries(campos.map(campo => [campo, { ...nullableString, example: fichaExemplo[campo] ?? null }]))
}

const camposColeta = [
  ...camposFicha.slice(0, 14),
  'altura',
  'exsudado',
  'frutos',
  'flores',
  'flores_cor_calice',
  'flores_cor_corola',
  'luminosidade'
]

export const schemas: Record<string, OpenApiObject> = {
  // ---------------------------------------------------------------- Erros
  Erro: {
    type: 'object',
    description: 'Envelope padrão de erro da API v1.',
    required: ['error'],
    properties: {
      error: {
        type: 'object',
        required: ['type', 'message'],
        properties: {
          type: {
            type: 'string',
            description: 'Código do tipo de erro (ex.: `bad_request`, `unauthorized`, `access_expired`, `forbidden`, `not_found`, `conflict`, `unprocessable_entity`, `too_many_requests`, `internal_server_error`). As rotas de transcrição usam códigos próprios (ex.: `versao_conflitante`).',
            example: 'bad_request'
          },
          message: {
            type: 'string', description: 'Mensagem legível descrevendo o erro.', example: 'Nome do solo não pode ser vazio'
          },
          report: { description: 'Detalhes adicionais (opcional).', nullable: true }
        }
      }
    }
  },
  ErroUpload: {
    type: 'object',
    description: 'Erro devolvido pelos middlewares de upload/validação de lembrete (formato diferente do envelope padrão).',
    properties: {
      error: {
        type: 'object',
        properties: {
          statusCode: { type: 'integer', example: 400 },
          name: { type: 'string', example: 'BadRequestError' },
          message: { type: 'string', example: 'Tipo de arquivo não suportado: application/pdf' }
        }
      }
    }
  },
  Mensagem: {
    type: 'object',
    properties: { message: { type: 'string', example: 'Participante adicionado com sucesso.' } }
  },

  // ---------------------------------------------------------------- Autenticação
  LoginInput: {
    type: 'object',
    required: ['email', 'senha'],
    properties: {
      email: {
        type: 'string', format: 'email', example: 'curador@utfpr.edu.br'
      },
      senha: {
        type: 'string', format: 'password', example: 'minhaSenha123'
      }
    }
  },
  RefreshInput: {
    type: 'object',
    description: 'O refresh token pode vir no corpo (apps móveis) ou no cookie HTTP-only `refresh_token` (navegador). `refreshToken` é aceito como alias.',
    properties: {
      refresh_token: { type: 'string', example: 'b0f7c4e2...' }
    }
  },
  LogoutInput: {
    type: 'object',
    properties: {
      refresh_token: { type: 'string', description: 'Refresh token da sessão (opcional se enviado por cookie).' },
      all: {
        type: 'boolean', default: false, description: 'Quando `true`, encerra todas as sessões do usuário.'
      }
    }
  },
  UsuarioSessao: {
    type: 'object',
    description: 'Dados públicos do usuário autenticado.',
    required: [
      'id',
      'nome',
      'email',
      'tipo_usuario_id'
    ],
    properties: {
      id: { type: 'integer', example: 1 },
      nome: { type: 'string', example: 'Maria Curadora' },
      email: {
        type: 'string', format: 'email', example: 'curador@utfpr.edu.br'
      },
      tipo_usuario_id: {
        type: 'integer',
        enum: [
          1,
          2,
          3,
          4
        ],
        description: '1 = Curador, 2 = Operador, 3 = Identificador, 4 = Expedicionário.',
        example: 1
      }
    }
  },
  RegraAutorizacao: {
    type: 'object',
    description: 'Regra CASL concedida ao usuário. O front usa essas regras para habilitar/ocultar funcionalidades.',
    required: ['action', 'resource'],
    properties: {
      action: {
        oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
        description: 'Ação permitida (`read`, `create`, `update`, `delete`).',
        example: 'read'
      },
      resource: { type: 'string', example: 'Expedicao' },
      conditions: {
        type: 'object',
        description: 'Condições extras (ex.: `{ "created_by": 7 }` para o Expedicionário só alterar o que criou).',
        additionalProperties: true
      }
    }
  },
  Sessao: {
    type: 'object',
    description: 'Tokens da sessão. O refresh token também é enviado no cookie HTTP-only `refresh_token` (Path=/api/auth).',
    required: [
      'access_token',
      'refresh_token',
      'token_type',
      'expires_in',
      'user',
      'rules'
    ],
    properties: {
      access_token: {
        type: 'string', description: 'JWT de acesso, enviado em `Authorization: Bearer <token>`.', example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...'
      },
      refresh_token: {
        type: 'string', description: 'Token opaco para renovar a sessão em `POST /auth/refresh`.', example: 'b0f7c4e2...'
      },
      token_type: {
        type: 'string', enum: ['Bearer'], example: 'Bearer'
      },
      expires_in: {
        type: 'integer', description: 'Validade do access token em segundos.', example: 900
      },
      user: ref('UsuarioSessao'),
      rules: arrayOf('RegraAutorizacao')
    }
  },
  Me: {
    type: 'object',
    required: ['user', 'rules'],
    properties: {
      user: ref('UsuarioSessao'),
      rules: arrayOf('RegraAutorizacao')
    }
  },

  // ---------------------------------------------------------------- Localização
  Pais: {
    type: 'object',
    required: [
      'id',
      'nome',
      'sigla'
    ],
    properties: {
      id: { type: 'integer', example: 76 },
      nome: { type: 'string', example: 'Brasil' },
      sigla: { ...nullableString, example: 'BRA' }
    }
  },
  Estado: {
    type: 'object',
    required: [
      'id',
      'nome',
      'sigla'
    ],
    properties: {
      id: { type: 'integer', example: 16 },
      nome: { type: 'string', example: 'Paraná' },
      sigla: { type: 'string', example: 'PR' }
    }
  },

  // ---------------------------------------------------------------- Taxonomia
  Reino: nomeado('Reino taxonômico.', { type: 'integer', example: 1 }, 'Plantae'),
  Familia: {
    type: 'object',
    required: [
      'id',
      'nome',
      'reino'
    ],
    properties: {
      id: { type: 'integer', example: 120 },
      nome: { type: 'string', example: 'Myrtaceae' },
      reino: { allOf: [ref('Reino')], nullable: true }
    }
  },

  // ---------------------------------------------------------------- Cadastros auxiliares
  NomeInput: {
    type: 'object',
    required: ['nome'],
    properties: {
      nome: {
        type: 'string', minLength: 1, description: 'Nome (espaços nas pontas são removidos).', example: 'Latossolo'
      }
    }
  },
  Solo: nomeado('Tipo de solo.', { type: 'integer', example: 3 }, 'Latossolo'),
  Relevo: nomeado('Tipo de relevo.', bigintId, 'Ondulado'),
  Vegetacao: nomeado('Tipo de vegetação.', bigintId, 'Floresta Ombrófila Mista'),
  FaseSucessional: nomeado('Fase sucessional da vegetação.', bigintId, 'Secundária inicial'),

  // ---------------------------------------------------------------- Locais de coleta
  LocalColetaRelacao: {
    type: 'object',
    properties: {
      id: { oneOf: [{ type: 'integer' }, { type: 'string' }], example: 1 },
      nome: { type: 'string', example: 'Paraná' },
      sigla: { ...nullableString, example: 'PR' }
    }
  },
  LocalColetaCidade: {
    type: 'object',
    properties: {
      id: { oneOf: [{ type: 'integer' }, { type: 'string' }], example: 4104303 },
      nome: { type: 'string', example: 'Campo Mourão' },
      estado: {
        nullable: true,
        allOf: [
          ref('LocalColetaRelacao'),
          {
            type: 'object',
            properties: { pais: { allOf: [ref('LocalColetaRelacao')], nullable: true } }
          }
        ]
      }
    }
  },
  LocalColeta: {
    type: 'object',
    required: [
      'id',
      'descricao',
      'cidade_id'
    ],
    properties: {
      id: { oneOf: [{ type: 'integer' }, { type: 'string' }], example: 10 },
      descricao: { ...nullableString, example: 'Parque Estadual Lago Azul' },
      cidade_id: {
        oneOf: [{ type: 'integer' }, { type: 'string' }], nullable: true, example: 4104303
      },
      fase_sucessional_id: {
        oneOf: [{ type: 'integer' }, { type: 'string' }], nullable: true, example: 2
      },
      cidade: { allOf: [ref('LocalColetaCidade')], nullable: true },
      fase_sucessional: {
        type: 'object',
        nullable: true,
        properties: {
          id: { oneOf: [{ type: 'integer' }, { type: 'string' }], example: 2 },
          nome: { type: 'string', example: 'Secundária inicial' }
        }
      }
    }
  },
  LocalColetaInput: {
    type: 'object',
    required: ['descricao', 'cidade_id'],
    properties: {
      descricao: {
        type: 'string', minLength: 1, description: 'Descrição do local (espaços repetidos são normalizados). Única por cidade.', example: 'Parque Estadual Lago Azul'
      },
      cidade_id: {
        type: 'integer', description: 'ID da cidade (aceita inteiro ou string numérica).', example: 4104303
      },
      fase_sucessional_id: {
        type: 'integer', nullable: true, description: 'ID da fase sucessional (opcional).', example: 2
      }
    }
  },
  LocalColetaPagina: {
    type: 'object',
    description: 'Listagem paginada. Quando `getAll=true`, apenas `resultado` é devolvido.',
    required: ['resultado'],
    properties: {
      metadados: {
        type: 'object',
        properties: {
          total: { type: 'integer', example: 57 },
          pagina: { type: 'integer', example: 1 },
          limite: { type: 'integer', example: 20 }
        }
      },
      resultado: arrayOf('LocalColeta')
    }
  },

  // ---------------------------------------------------------------- Expedições
  RotaInput: {
    type: 'object',
    required: ['cidade_id'],
    description: 'Cidade visitada na expedição. A posição na lista define a ordem da rota.',
    properties: {
      cidade_id: {
        type: 'integer', minimum: 1, example: 4104303
      },
      locais_coleta_ids: {
        type: 'array',
        items: { type: 'integer', minimum: 1 },
        description: 'Locais de coleta da cidade a visitar. Devem pertencer à cidade da rota.',
        example: [10, 11]
      }
    }
  },
  Expedicao: {
    type: 'object',
    required: [
      'id',
      'data_inicio',
      'data_fim',
      'cidade_id'
    ],
    properties: {
      id: { type: 'integer', example: 5 },
      descricao: { ...nullableString, example: 'Levantamento florístico no Lago Azul' },
      data_inicio: {
        type: 'string', format: 'date', example: '2026-03-10'
      },
      data_fim: {
        type: 'string', format: 'date', example: '2026-03-14'
      },
      cidade_id: {
        type: 'integer', description: 'Cidade de destino principal.', example: 4104303
      },
      ...auditoria
    }
  },
  ExpedicaoInput: {
    type: 'object',
    required: [
      'data_inicio',
      'data_fim',
      'cidade_id'
    ],
    properties: {
      descricao: { ...nullableString, example: 'Levantamento florístico no Lago Azul' },
      data_inicio: {
        type: 'string', format: 'date', description: 'Formato `YYYY-MM-DD`.', example: '2026-03-10'
      },
      data_fim: {
        type: 'string', format: 'date', description: 'Formato `YYYY-MM-DD`. Não pode ser anterior a `data_inicio`.', example: '2026-03-14'
      },
      cidade_id: {
        type: 'integer', minimum: 1, example: 4104303
      },
      participantes: {
        type: 'array', items: { type: 'integer' }, description: 'IDs dos usuários participantes.', example: [7, 9]
      },
      rotas: arrayOf('RotaInput')
    }
  },
  ExpedicaoAtualizacao: {
    type: 'object',
    required: [
      'data_inicio',
      'data_fim',
      'cidade_id'
    ],
    properties: {
      descricao: { ...nullableString, example: 'Levantamento florístico (2ª etapa)' },
      data_inicio: {
        type: 'string', format: 'date', example: '2026-03-10'
      },
      data_fim: {
        type: 'string', format: 'date', example: '2026-03-15'
      },
      cidade_id: {
        type: 'integer', minimum: 1, example: 4104303
      }
    }
  },
  ExpedicaoListItem: {
    allOf: [
      ref('Expedicao'),
      {
        type: 'object',
        properties: {
          cidade_nome: { ...nullableString, example: 'Campo Mourão' },
          estado_sigla: { ...nullableString, example: 'PR' },
          participantes: {
            type: 'array',
            items: {
              type: 'object',
              properties: { id: { type: 'integer', example: 7 }, nome: { type: 'string', example: 'João Expedicionário' } }
            }
          },
          rotas: {
            type: 'array', items: { type: 'integer' }, description: 'IDs das cidades da rota, em ordem.', example: [4104303, 4115200]
          }
        }
      }
    ]
  },
  ExpedicaoPagina: paginado(ref('ExpedicaoListItem'), 'Página de expedições.'),
  ExpedicaoDetalhada: {
    allOf: [
      ref('Expedicao'),
      {
        type: 'object',
        properties: {
          participantes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'integer', example: 7 },
                nome: { type: 'string', example: 'João Expedicionário' },
                email: { type: 'string', example: 'joao@utfpr.edu.br' }
              }
            }
          },
          rotas: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                cidade_id: { type: 'integer', example: 4104303 },
                ordem: { type: 'integer', example: 1 },
                nome_cidade: { type: 'string', example: 'Campo Mourão' },
                estado: {
                  type: 'integer', description: 'ID do estado da cidade (mantido por compatibilidade).', example: 16
                },
                estado_nome: { ...nullableString, example: 'Paraná' },
                estado_sigla: { ...nullableString, example: 'PR' },
                locais_coleta: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'integer', example: 10 },
                      descricao: { ...nullableString, example: 'Parque Estadual Lago Azul' }
                    }
                  }
                }
              }
            }
          }
        }
      }
    ]
  },
  AdicionaParticipanteInput: {
    type: 'object',
    required: ['usuarioId'],
    properties: {
      usuarioId: {
        type: 'integer', minimum: 1, example: 9
      }
    }
  },
  SubstituiRotasInput: {
    type: 'object',
    required: ['rotas'],
    properties: { rotas: arrayOf('RotaInput') }
  },

  // ---------------------------------------------------------------- Eventos
  Coleta: {
    type: 'object',
    description: 'Ficha de coleta (todos os campos são texto livre e opcionais). Campos não enviados são gravados como `null`.',
    properties: {
      ...fichaProperties(camposColeta),
      altura: { ...nullableString, example: '1,5 m' },
      exsudado: { ...nullableString, example: null },
      flores_cor_calice: { ...nullableString, example: 'Verde' },
      flores_cor_corola: { ...nullableString, example: 'Branca' }
    }
  },
  Evento: {
    type: 'object',
    description: 'Registro feito durante uma expedição: um diário de campo (`DIARIO`) ou uma coleta (`COLETA`).',
    required: [
      'id',
      'expedicao_id',
      'tipo',
      'data_captura'
    ],
    properties: {
      id: { type: 'integer', example: 31 },
      expedicao_id: { type: 'integer', example: 5 },
      tipo: {
        type: 'string', enum: ['DIARIO', 'COLETA'], example: 'COLETA'
      },
      data_captura: { ...dateTime, example: '2026-03-11T14:32:00.000Z' },
      latitude: {
        type: 'number', nullable: true, example: -24.0466
      },
      longitude: {
        type: 'number', nullable: true, example: -52.3780
      },
      altitude: {
        type: 'number', nullable: true, example: 630
      },
      observacoes: { ...nullableString, example: 'Indivíduo com frutos maduros' },
      coleta: { allOf: [ref('Coleta')], nullable: true },
      numero_coleta: {
        ...nullableString, maxLength: 50, description: 'Número da coleta. O mesmo número na mesma expedição identifica a mesma coleta física.', example: '123'
      },
      client_uuid: clientUuid,
      ...auditoria
    }
  },
  EventoInput: {
    type: 'object',
    required: ['tipo', 'data_captura'],
    properties: {
      tipo: {
        type: 'string', enum: ['DIARIO', 'COLETA'], example: 'COLETA'
      },
      data_captura: {
        ...dateTime, description: 'Data/hora ISO 8601.', example: '2026-03-11T14:32:00.000Z'
      },
      latitude: {
        type: 'number', nullable: true, example: -24.0466
      },
      longitude: {
        type: 'number', nullable: true, example: -52.3780
      },
      altitude: {
        type: 'number', nullable: true, example: 630
      },
      observacoes: { ...nullableString, example: 'Indivíduo com frutos maduros' },
      coleta: ref('Coleta'),
      numero_coleta: {
        oneOf: [{ type: 'string' }, { type: 'integer' }], maxLength: 50, description: 'Só é aceito em eventos do tipo `COLETA`.', example: '123'
      },
      client_uuid: clientUuid
    }
  },
  EventoAtualizacao: {
    type: 'object',
    description: 'Atualização parcial: apenas os campos enviados são alterados. Enviar `null` limpa o campo.',
    properties: {
      tipo: { type: 'string', enum: ['DIARIO', 'COLETA'] },
      data_captura: dateTime,
      latitude: { type: 'number', nullable: true },
      longitude: { type: 'number', nullable: true },
      altitude: { type: 'number', nullable: true },
      observacoes: nullableString,
      coleta: { allOf: [ref('Coleta')], nullable: true }
    }
  },
  EventoPagina: paginado(ref('Evento'), 'Página de eventos, ordenados por `data_captura` decrescente.'),

  // ---------------------------------------------------------------- Evidências
  Evidencia: {
    type: 'object',
    description: 'Arquivo (foto, vídeo ou áudio) anexado a um evento.',
    required: [
      'id',
      'evento_id',
      'nome',
      'arquivo',
      'mime_type',
      'tamanho',
      'data_captura',
      'url'
    ],
    properties: {
      id: { type: 'integer', example: 88 },
      evento_id: { type: 'integer', example: 31 },
      nome: { type: 'string', example: 'folha-frente.jpg' },
      arquivo: {
        type: 'string', description: 'Nome do arquivo armazenado no servidor.', example: '1741703520000-a1b2.jpg'
      },
      mime_type: { type: 'string', example: 'image/jpeg' },
      tamanho: {
        type: 'integer', description: 'Tamanho em bytes.', example: 482133
      },
      data_captura: { ...dateTime, example: '2026-03-11T14:33:10.000Z' },
      client_uuid: clientUuid,
      url: {
        type: 'string', description: 'Caminho público do arquivo.', example: '/images/evidencias/1741703520000-a1b2.jpg'
      },
      ...auditoria
    }
  },
  EvidenciaListItem: {
    allOf: [
      ref('Evidencia'),
      {
        type: 'object',
        properties: { transcricao: { allOf: [ref('TranscricaoResumo')], nullable: true } }
      }
    ]
  },
  EvidenciaUpload: {
    type: 'object',
    required: [
      'arquivo',
      'nome',
      'data_captura'
    ],
    properties: {
      arquivo: {
        type: 'string',
        format: 'binary',
        description: 'Arquivo da evidência. Tipos aceitos: image/jpeg, image/png, image/webp, video/mp4, video/quicktime, audio/mpeg, audio/mp4, audio/wav. Tamanho máximo: 200 MB (configurável via `EVIDENCIA_MAX_FILE_SIZE_MB`).'
      },
      nome: { type: 'string', example: 'folha-frente.jpg' },
      data_captura: { ...dateTime, example: '2026-03-11T14:33:10.000Z' },
      client_uuid: { type: 'string', format: 'uuid' }
    }
  },

  // ---------------------------------------------------------------- Transcrições
  TranscricaoResumo: {
    type: 'object',
    properties: {
      status: {
        type: 'string',
        enum: [
          'processando',
          'concluida',
          'erro'
        ],
        example: 'concluida'
      },
      versao: { type: 'integer', example: 1 }
    }
  },
  Transcricao: {
    type: 'object',
    description: 'Transcrição de uma evidência de áudio.',
    properties: {
      evidencia_id: { type: 'integer', example: 90 },
      status: {
        type: 'string',
        enum: [
          'processando',
          'concluida',
          'erro'
        ],
        example: 'concluida'
      },
      texto_original: {
        ...nullableString, description: 'Texto gerado pelo serviço de transcrição.', example: 'Coleta número cento e vinte e três, arbusto de um metro e meio...'
      },
      texto_revisado: {
        ...nullableString, description: 'Texto corrigido manualmente.', example: 'Coleta nº 123, arbusto de 1,5 m...'
      },
      versao: {
        type: 'integer', description: 'Versão usada no controle de concorrência otimista.', example: 2
      },
      gerado_por: {
        type: 'integer', nullable: true, example: 1
      },
      gerado_por_nome: { ...nullableString, example: 'Maria Curadora' },
      gerado_em: { ...dateTime, nullable: true },
      revisado_por: {
        type: 'integer', nullable: true, example: 1
      },
      revisado_por_nome: { ...nullableString, example: 'Maria Curadora' },
      revisado_em: { ...dateTime, nullable: true },
      codigo_erro: {
        ...nullableString, description: 'Código da última falha, quando `status = erro`.', example: null
      },
      processamento_expira_em: {
        ...dateTime, nullable: true, description: 'Fim do lease da tentativa em andamento.'
      }
    }
  },
  TranscricaoRevisao: {
    type: 'object',
    required: ['texto_revisado', 'versao'],
    properties: {
      texto_revisado: {
        type: 'string', minLength: 1, example: 'Coleta nº 123, arbusto de 1,5 m...'
      },
      versao: {
        type: 'integer', minimum: 1, description: 'Versão atual da transcrição (a que foi lida).', example: 1
      }
    }
  },

  // ---------------------------------------------------------------- Lembretes
  Lembrete: {
    type: 'object',
    description: 'Lembrete de coleta: rascunho da ficha de uma planta a ser coletada/identificada.',
    required: [
      'id',
      'data_coleta',
      'local_coleta'
    ],
    properties: {
      id: { type: 'integer', example: 12 },
      data_coleta: {
        type: 'string', format: 'date', example: '2026-03-11'
      },
      local_coleta: { type: 'string', example: 'Parque Estadual Lago Azul' },
      descricao: { ...nullableString, example: 'Voltar com tesoura de poda' },
      latitude: {
        type: 'number', nullable: true, example: -24.0466
      },
      longitude: {
        type: 'number', nullable: true, example: -52.3780
      },
      ...fichaProperties(camposFicha),
      expedicao_id: {
        type: 'integer', nullable: true, description: 'Expedição de origem (não muda após a criação).', example: 5
      },
      client_uuid: clientUuid,
      ...auditoria
    }
  },
  LembreteInput: {
    type: 'object',
    required: ['data_coleta', 'local_coleta'],
    properties: {
      data_coleta: {
        type: 'string', format: 'date', example: '2026-03-11'
      },
      local_coleta: { type: 'string', example: 'Parque Estadual Lago Azul' },
      descricao: { ...nullableString, example: 'Voltar com tesoura de poda' },
      latitude: {
        type: 'number', nullable: true, example: -24.0466
      },
      longitude: {
        type: 'number', nullable: true, example: -52.3780
      },
      ...fichaProperties(camposFicha),
      expedicao_id: {
        type: 'integer', nullable: true, description: 'Expedição de origem (opcional).', example: 5
      },
      client_uuid: clientUuid
    }
  },
  LembreteAtualizacao: {
    type: 'object',
    description: 'Atualização parcial: apenas os campos enviados são alterados. `expedicao_id` e `client_uuid` não podem ser alterados.',
    properties: {
      data_coleta: { type: 'string', format: 'date' },
      local_coleta: { type: 'string' },
      descricao: nullableString,
      latitude: { type: 'number', nullable: true },
      longitude: { type: 'number', nullable: true },
      ...fichaProperties(camposFicha)
    }
  },
  LembreteEvidencia: {
    type: 'object',
    description: 'Foto anexada a um lembrete.',
    properties: {
      id: { type: 'integer', example: 40 },
      lembrete_id: { type: 'integer', example: 12 },
      nome: { type: 'string', example: 'pitangueira.jpg' },
      arquivo: { type: 'string', example: '1741703520000-c3d4.jpg' },
      mime_type: { type: 'string', example: 'image/jpeg' },
      tamanho: { type: 'integer', example: 310245 },
      data_captura: { ...dateTime, example: '2026-03-11T14:33:10.000Z' },
      client_uuid: clientUuid,
      url: { type: 'string', example: '/images/lembretes/1741703520000-c3d4.jpg' },
      ...auditoria
    }
  },
  LembreteEvidenciaUpload: {
    type: 'object',
    required: [
      'arquivo',
      'nome',
      'data_captura'
    ],
    properties: {
      arquivo: {
        type: 'string', format: 'binary', description: 'Foto do lembrete. Tipos aceitos: image/jpeg, image/png, image/webp.'
      },
      nome: { type: 'string', example: 'pitangueira.jpg' },
      data_captura: { ...dateTime, example: '2026-03-11T14:33:10.000Z' },
      client_uuid: { type: 'string', format: 'uuid' }
    }
  },
  LembreteComEvidencias: {
    allOf: [
      ref('Lembrete'),
      {
        type: 'object',
        properties: { evidencias: arrayOf('LembreteEvidencia') }
      }
    ]
  },
  LembretePagina: paginado(ref('LembreteComEvidencias'), 'Página de lembretes, cada um com suas fotos.')
}

function errorResponse(description: string, type: string, message: string): OpenApiObject {
  return {
    description,
    content: {
      'application/json': {
        schema: ref('Erro'),
        example: { error: { type, message } }
      }
    }
  }
}

export const responses: Record<string, OpenApiObject> = {
  BadRequest: errorResponse('Requisição inválida: parâmetros ou corpo fora do formato esperado.', 'bad_request', 'Nome do solo não pode ser vazio'),
  Unauthorized: {
    description: 'Não autenticado: token ausente, inválido ou expirado. Quando o access token expira, `type` é `access_expired` e o cliente deve chamar `POST /auth/refresh`.',
    content: {
      'application/json': {
        schema: ref('Erro'),
        examples: {
          naoAutenticado: { summary: 'Token ausente ou inválido', value: { error: { type: 'unauthorized', message: 'Unauthorized' } } },
          tokenExpirado: { summary: 'Access token expirado', value: { error: { type: 'access_expired', message: 'Access token expired' } } }
        }
      }
    }
  },
  Forbidden: errorResponse('Sem permissão para executar a ação (perfil insuficiente ou usuário não participa da expedição).', 'forbidden', 'Forbidden'),
  NotFound: errorResponse('Recurso não encontrado.', 'not_found', 'Registro não encontrado'),
  Conflict: errorResponse('Conflito com o estado atual do recurso (nome duplicado, registro em uso, versão desatualizada...).', 'conflict', 'Já existe um registro com esse nome'),
  UnsupportedMediaType: errorResponse('Formato de arquivo não suportado para a operação.', 'formato_incompativel', 'Apenas evidências de áudio podem ser transcritas.'),
  UnprocessableEntity: errorResponse('Dados válidos sintaticamente, mas que violam uma regra do banco de dados.', 'unprocessable_entity', 'Valor fora do intervalo permitido'),
  TooManyRequests: errorResponse('Limite de tentativas excedido.', 'too_many_requests', 'Muitas tentativas de login. Tente novamente em 15 minutos.'),
  InternalServerError: errorResponse('Erro interno do servidor.', 'internal_server_error', 'Erro interno'),
  BadGateway: errorResponse('O serviço externo não devolveu uma resposta válida.', 'resposta_invalida', 'O serviço não reconheceu texto neste áudio.')
}

export const securitySchemes: Record<string, OpenApiObject> = {
  BearerAuth: {
    type: 'http',
    scheme: 'bearer',
    bearerFormat: 'JWT',
    description: 'Access token obtido em `POST /auth/login` (válido por 15 minutos). Tokens do login legado também são aceitos durante a transição.'
  }
}
