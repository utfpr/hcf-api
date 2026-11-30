import {
  arrayOf,
  errors,
  json,
  jsonBody,
  noContent,
  type OpenApiObject,
  orderParam,
  paginationParams,
  pathId,
  permission,
  query,
  ref
} from '../helpers'

const AUTENTICADO = 'qualquer usuário autenticado.'
const CURADOR_OPERADOR = 'Curador ou Operador.'
const EXPEDICIONARIO_PARTICIPANTE = 'Curador ou Operador. Expedicionário também pode, desde que participe da expedição.'
const EXPEDICIONARIO_DONO = 'Curador ou Operador. Expedicionário só pode alterar/excluir o que ele mesmo criou e precisa participar da expedição.'

const expedicaoId = pathId('expedicaoId', 'ID da expedição.')
const eventoId = pathId('eventoId', 'ID do evento.')
const lembreteId = pathId('lembreteId', 'ID do lembrete.')

const uploadErro = {
  description: 'Arquivo ausente, tipo não suportado, tamanho excedido ou campos inválidos. Erros do middleware de upload usam o formato `ErroUpload`.',
  content: {
    'application/json': {
      schema: { oneOf: [ref('Erro'), ref('ErroUpload')] }
    }
  }
}

function multipart(schema: string): OpenApiObject {
  return {
    required: true,
    content: {
      'multipart/form-data': {
        schema: ref(schema),
        encoding: { arquivo: { contentType: 'image/jpeg, image/png, image/webp, video/mp4, video/quicktime, audio/mpeg, audio/mp4, audio/wav' } }
      }
    }
  }
}

const rotasExemplo = [{ cidade_id: 4104303, locais_coleta_ids: [10, 11] }, { cidade_id: 4115200 }]

export const expedicaoPaths: Record<string, OpenApiObject> = {
  '/v1/expedicoes': {
    get: {
      tags: ['Expedições'],
      summary: 'Lista expedições',
      description: `Lista paginada de expedições com cidade de destino, participantes e IDs das cidades da rota. Ordenação padrão: \`id:desc\`.${permission(AUTENTICADO)}`,
      operationId: 'listaExpedicoes',
      parameters: [
        query('cidade_id', 'Filtra pela cidade de destino.', { type: 'integer' }),
        query('usuario_id', 'Filtra pelas expedições em que o usuário participa.', { type: 'integer' }),
        query('data_inicio_de', 'Data de início a partir de (YYYY-MM-DD).', { type: 'string', format: 'date' }),
        query('data_inicio_ate', 'Data de início até (YYYY-MM-DD).', { type: 'string', format: 'date' }),
        query('data_fim_de', 'Data de fim a partir de (YYYY-MM-DD).', { type: 'string', format: 'date' }),
        query('data_fim_ate', 'Data de fim até (YYYY-MM-DD).', { type: 'string', format: 'date' }),
        orderParam([
          'id',
          'data_inicio',
          'data_fim'
        ]),
        ...paginationParams
      ],
      responses: {
        200: json('Página de expedições.', ref('ExpedicaoPagina')),
        ...errors(400, 401, 500)
      }
    },
    post: {
      tags: ['Expedições'],
      summary: 'Cadastra expedição',
      description: `Cria a expedição junto com participantes e rotas em uma única transação. Os locais de coleta de cada rota precisam pertencer à cidade da rota.${permission(CURADOR_OPERADOR)}`,
      operationId: 'cadastraExpedicao',
      requestBody: jsonBody(ref('ExpedicaoInput'), {
        descricao: 'Levantamento florístico no Lago Azul',
        data_inicio: '2026-03-10',
        data_fim: '2026-03-14',
        cidade_id: 4104303,
        participantes: [7, 9],
        rotas: rotasExemplo
      }),
      responses: {
        201: json('Expedição criada.', ref('Expedicao')),
        ...errors(400, 401, 403, 500)
      }
    }
  },
  '/v1/expedicoes/{expedicaoId}': {
    parameters: [expedicaoId],
    get: {
      tags: ['Expedições'],
      summary: 'Busca expedição pelo ID',
      description: `Retorna a expedição com participantes (nome e e-mail) e rotas detalhadas (cidade, estado e locais de coleta).${permission(AUTENTICADO)}`,
      operationId: 'buscaExpedicao',
      responses: {
        200: json('Expedição encontrada.', ref('ExpedicaoDetalhada')),
        ...errors(400, 401, 404, 500)
      }
    },
    put: {
      tags: ['Expedições'],
      summary: 'Atualiza expedição',
      description: `Atualiza descrição, datas e cidade de destino. Participantes e rotas têm rotas próprias.${permission(CURADOR_OPERADOR)}`,
      operationId: 'atualizaExpedicao',
      requestBody: jsonBody(ref('ExpedicaoAtualizacao'), {
        descricao: 'Levantamento florístico (2ª etapa)', data_inicio: '2026-03-10', data_fim: '2026-03-15', cidade_id: 4104303
      }),
      responses: {
        200: json('Expedição atualizada.', ref('Expedicao')),
        ...errors(400, 401, 403, 404, 500)
      }
    },
    delete: {
      tags: ['Expedições'],
      summary: 'Remove expedição',
      description: `Exclui a expedição.${permission(CURADOR_OPERADOR)}`,
      operationId: 'removeExpedicao',
      responses: {
        204: noContent('Expedição removida.'),
        ...errors(400, 401, 403, 404, 500)
      }
    }
  },
  '/v1/expedicoes/{expedicaoId}/participantes': {
    parameters: [expedicaoId],
    post: {
      tags: ['Expedições'],
      summary: 'Adiciona participante',
      description: `Inclui um usuário como participante da expedição.${permission(CURADOR_OPERADOR)}`,
      operationId: 'adicionaParticipante',
      requestBody: jsonBody(ref('AdicionaParticipanteInput'), { usuarioId: 9 }),
      responses: {
        201: json('Participante adicionado.', ref('Mensagem'), { message: 'Participante adicionado com sucesso.' }),
        ...errors(400, 401, 403, 409, 500)
      }
    }
  },
  '/v1/expedicoes/{expedicaoId}/participantes/{usuarioId}': {
    parameters: [expedicaoId, pathId('usuarioId', 'ID do usuário participante.')],
    delete: {
      tags: ['Expedições'],
      summary: 'Remove participante',
      description: `Retira o usuário da lista de participantes.${permission(CURADOR_OPERADOR)}`,
      operationId: 'removeParticipante',
      responses: {
        204: noContent('Participante removido.'),
        ...errors(400, 401, 403, 500)
      }
    }
  },
  '/v1/expedicoes/{expedicaoId}/rotas': {
    parameters: [expedicaoId],
    put: {
      tags: ['Expedições'],
      summary: 'Substitui as rotas',
      description: `Troca todas as rotas da expedição pela lista enviada. A ordem da lista define a ordem da rota.${permission(CURADOR_OPERADOR)}`,
      operationId: 'substituiRotas',
      requestBody: jsonBody(ref('SubstituiRotasInput'), { rotas: rotasExemplo }),
      responses: {
        204: noContent('Rotas substituídas.'),
        ...errors(400, 401, 403, 404, 500)
      }
    }
  }
}

const eventoExemplo = {
  tipo: 'COLETA',
  data_captura: '2026-03-11T14:32:00.000Z',
  latitude: -24.0466,
  longitude: -52.378,
  altitude: 630,
  observacoes: 'Indivíduo com frutos maduros',
  numero_coleta: '123',
  client_uuid: '3f1c2a9e-8b7d-4c1e-9f0a-2b6d5e4c3a10',
  coleta: {
    familia: 'Myrtaceae',
    nome_popular: 'Pitangueira',
    nome_cientifico: 'Eugenia uniflora L.',
    municipio: 'Campo Mourão',
    estado: 'PR',
    habito: 'Arbusto',
    altura: '1,5 m',
    frutos: 'Baga vermelha'
  }
}

export const eventoPaths: Record<string, OpenApiObject> = {
  '/v1/expedicoes/{expedicaoId}/eventos': {
    parameters: [expedicaoId],
    get: {
      tags: ['Eventos'],
      summary: 'Lista eventos da expedição',
      description: `Lista paginada dos eventos (diários e coletas) da expedição, do mais recente ao mais antigo.${permission(AUTENTICADO)}`,
      operationId: 'listaEventos',
      parameters: [
        query('tipo', 'Filtra pelo tipo do evento.', { type: 'string', enum: ['DIARIO', 'COLETA'] }),
        query('data_captura_de', 'Data/hora de captura a partir de (ISO 8601).', { type: 'string', format: 'date-time' }),
        query('data_captura_ate', 'Data/hora de captura até (ISO 8601).', { type: 'string', format: 'date-time' }),
        ...paginationParams
      ],
      responses: {
        200: json('Página de eventos.', ref('EventoPagina')),
        ...errors(400, 401, 500)
      }
    },
    post: {
      tags: ['Eventos'],
      summary: 'Registra evento',
      description: `Cria um evento na expedição. Envie \`client_uuid\` para tornar a criação idempotente (sincronização offline do app): um reenvio com o mesmo UUID devolve o evento já existente.${permission(EXPEDICIONARIO_PARTICIPANTE)}`,
      operationId: 'criaEvento',
      requestBody: jsonBody(ref('EventoInput'), eventoExemplo),
      responses: {
        201: json('Evento criado (ou já existente, no caso de reenvio com o mesmo `client_uuid`).', ref('Evento')),
        ...errors(400, 401, 403, 404, 422, 500)
      }
    }
  },
  '/v1/eventos/{eventoId}': {
    parameters: [eventoId],
    get: {
      tags: ['Eventos'],
      summary: 'Busca evento pelo ID',
      description: `Retorna um evento.${permission(AUTENTICADO)}`,
      operationId: 'buscaEvento',
      responses: {
        200: json('Evento encontrado.', ref('Evento')),
        ...errors(400, 401, 404, 500)
      }
    },
    put: {
      tags: ['Eventos'],
      summary: 'Atualiza evento',
      description: `Atualização parcial: só os campos enviados mudam.${permission(EXPEDICIONARIO_DONO)}`,
      operationId: 'atualizaEvento',
      requestBody: jsonBody(ref('EventoAtualizacao'), { observacoes: 'Frutos coletados em saco 3', altitude: 645 }),
      responses: {
        200: json('Evento atualizado.', ref('Evento')),
        ...errors(400, 401, 403, 404, 422, 500)
      }
    },
    delete: {
      tags: ['Eventos'],
      summary: 'Remove evento',
      description: `Exclui o evento.${permission(EXPEDICIONARIO_DONO)}`,
      operationId: 'removeEvento',
      responses: {
        204: noContent('Evento removido.'),
        ...errors(400, 401, 403, 404, 422, 500)
      }
    }
  }
}

export const evidenciaPaths: Record<string, OpenApiObject> = {
  '/v1/eventos/{eventoId}/evidencias': {
    parameters: [eventoId],
    get: {
      tags: ['Evidências'],
      summary: 'Lista evidências do evento',
      description: `Retorna os arquivos do evento com a URL pública e o resumo da transcrição (para áudios).${permission(AUTENTICADO)}`,
      operationId: 'listaEvidencias',
      responses: {
        200: json('Evidências do evento.', arrayOf('EvidenciaListItem')),
        ...errors(400, 401, 500)
      }
    },
    post: {
      tags: ['Evidências'],
      summary: 'Envia evidência',
      description: `Faz upload de foto, vídeo ou áudio para o evento (\`multipart/form-data\`, campo do arquivo: \`arquivo\`). Envie \`client_uuid\` para tornar o envio idempotente.${permission('Curador ou Operador. Expedicionário também pode, desde que participe da expedição do evento.')}`,
      operationId: 'criaEvidencia',
      requestBody: multipart('EvidenciaUpload'),
      responses: {
        201: json('Evidência criada.', ref('Evidencia')),
        400: uploadErro,
        ...errors(401, 403, 404, 500)
      }
    }
  },
  '/v1/evidencias/{evidenciaId}': {
    parameters: [pathId('evidenciaId', 'ID da evidência.')],
    delete: {
      tags: ['Evidências'],
      summary: 'Remove evidência',
      description: `Exclui a evidência e o arquivo armazenado.${permission(EXPEDICIONARIO_DONO)}`,
      operationId: 'removeEvidencia',
      responses: {
        204: noContent('Evidência removida.'),
        ...errors(400, 401, 403, 404, 500)
      }
    }
  },
  '/v1/evidencias/{id}/transcricao': {
    parameters: [pathId('id', 'ID da evidência de áudio.')],
    get: {
      tags: ['Transcrições'],
      summary: 'Consulta a transcrição',
      description: `Retorna a transcrição da evidência, ou \`null\` se ela ainda não foi gerada.${permission(AUTENTICADO)}`,
      operationId: 'buscaTranscricao',
      responses: {
        200: json('Transcrição (ou `null`).', { allOf: [ref('Transcricao')], nullable: true }),
        ...errors(400, 401, 404, 500)
      }
    },
    post: {
      tags: ['Transcrições'],
      summary: 'Gera a transcrição',
      description: `Transcreve o áudio com o serviço de speech-to-text. Se já houver transcrição concluída, ela é devolvida sem reprocessar. Apenas evidências \`audio/*\` são aceitas. Um lease impede duas transcrições simultâneas do mesmo áudio.${permission(CURADOR_OPERADOR)}`,
      operationId: 'geraTranscricao',
      responses: {
        200: json('Transcrição concluída.', ref('Transcricao')),
        ...errors(400, 401, 403, 404, 409, 415, 500, 502)
      }
    },
    patch: {
      tags: ['Transcrições'],
      summary: 'Revisa a transcrição',
      description: `Grava o texto corrigido. Usa controle de concorrência otimista: envie a \`versao\` lida; se outra pessoa alterou antes, a API devolve 409 (\`versao_conflitante\`).${permission(CURADOR_OPERADOR)}`,
      operationId: 'revisaTranscricao',
      requestBody: jsonBody(ref('TranscricaoRevisao'), { texto_revisado: 'Coleta nº 123, arbusto de 1,5 m...', versao: 1 }),
      responses: {
        200: json('Transcrição revisada.', ref('Transcricao')),
        ...errors(400, 401, 403, 404, 409, 500)
      }
    }
  }
}

const lembreteExemplo = {
  data_coleta: '2026-03-11',
  local_coleta: 'Parque Estadual Lago Azul',
  descricao: 'Voltar com tesoura de poda',
  latitude: -24.0466,
  longitude: -52.378,
  familia: 'Myrtaceae',
  nome_popular: 'Pitangueira',
  expedicao_id: 5,
  client_uuid: '3f1c2a9e-8b7d-4c1e-9f0a-2b6d5e4c3a10'
}

const LEMBRETE_DONO = 'Curador ou Operador. Expedicionário só pode alterar/excluir lembretes que ele criou (e, se o lembrete for de uma expedição, precisa participar dela).'

export const lembretePaths: Record<string, OpenApiObject> = {
  '/v1/lembretes': {
    get: {
      tags: ['Lembretes'],
      summary: 'Lista lembretes',
      description: `Lista paginada de lembretes, cada um com suas fotos (para o app montar os cards sem chamadas extras).${permission(AUTENTICADO)}`,
      operationId: 'listaLembretes',
      parameters: [
        query('expedicao_id', 'Filtra pela expedição de origem.', { type: 'integer', minimum: 1 }),
        query('data_coleta_de', 'Data de coleta a partir de (YYYY-MM-DD).', { type: 'string', format: 'date' }),
        query('data_coleta_ate', 'Data de coleta até (YYYY-MM-DD).', { type: 'string', format: 'date' }),
        orderParam(['data_coleta', 'id']),
        ...paginationParams
      ],
      responses: {
        200: json('Página de lembretes.', ref('LembretePagina')),
        ...errors(400, 401, 500)
      }
    },
    post: {
      tags: ['Lembretes'],
      summary: 'Cria lembrete',
      description: `Cria um lembrete de coleta. Envie \`client_uuid\` para tornar a criação idempotente.${permission('Curador ou Operador. Expedicionário também pode; se informar `expedicao_id`, precisa participar da expedição.')}`,
      operationId: 'criaLembrete',
      requestBody: jsonBody(ref('LembreteInput'), lembreteExemplo),
      responses: {
        201: json('Lembrete criado.', ref('Lembrete')),
        ...errors(400, 401, 403, 404, 500)
      }
    }
  },
  '/v1/lembretes/{lembreteId}': {
    parameters: [lembreteId],
    get: {
      tags: ['Lembretes'],
      summary: 'Busca lembrete pelo ID',
      description: `Retorna um lembrete.${permission(AUTENTICADO)}`,
      operationId: 'buscaLembrete',
      responses: {
        200: json('Lembrete encontrado.', ref('Lembrete')),
        ...errors(400, 401, 404, 500)
      }
    },
    put: {
      tags: ['Lembretes'],
      summary: 'Atualiza lembrete',
      description: `Atualização parcial: só os campos enviados mudam.${permission(LEMBRETE_DONO)}`,
      operationId: 'atualizaLembrete',
      requestBody: jsonBody(ref('LembreteAtualizacao'), { descricao: 'Coletado em 12/03', frutos: 'Baga vermelha' }),
      responses: {
        200: json('Lembrete atualizado.', ref('Lembrete')),
        ...errors(400, 401, 403, 404, 500)
      }
    },
    delete: {
      tags: ['Lembretes'],
      summary: 'Remove lembrete',
      description: `Exclui o lembrete.${permission(LEMBRETE_DONO)}`,
      operationId: 'removeLembrete',
      responses: {
        204: noContent('Lembrete removido.'),
        ...errors(400, 401, 403, 404, 500)
      }
    }
  },
  '/v1/lembretes/{lembreteId}/evidencias': {
    parameters: [lembreteId],
    get: {
      tags: ['Lembretes'],
      summary: 'Lista fotos do lembrete',
      description: `Retorna as fotos do lembrete com a URL pública.${permission(AUTENTICADO)}`,
      operationId: 'listaLembreteEvidencias',
      responses: {
        200: json('Fotos do lembrete.', arrayOf('LembreteEvidencia')),
        ...errors(400, 401, 500)
      }
    },
    post: {
      tags: ['Lembretes'],
      summary: 'Envia foto do lembrete',
      description: `Faz upload de uma foto (\`multipart/form-data\`, campo do arquivo: \`arquivo\`; apenas JPEG, PNG ou WebP). Envie \`client_uuid\` para tornar o envio idempotente.${permission(LEMBRETE_DONO)}`,
      operationId: 'criaLembreteEvidencia',
      requestBody: {
        required: true,
        content: {
          'multipart/form-data': {
            schema: ref('LembreteEvidenciaUpload'),
            encoding: { arquivo: { contentType: 'image/jpeg, image/png, image/webp' } }
          }
        }
      },
      responses: {
        201: json('Foto adicionada.', ref('LembreteEvidencia')),
        400: uploadErro,
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: {
          description: 'Lembrete não encontrado.',
          content: { 'application/json': { schema: { oneOf: [ref('Erro'), ref('ErroUpload')] } } }
        },
        500: { $ref: '#/components/responses/InternalServerError' }
      }
    }
  },
  '/v1/lembretes/{lembreteId}/evidencias/{evidenciaId}': {
    parameters: [lembreteId, pathId('evidenciaId', 'ID da foto.')],
    delete: {
      tags: ['Lembretes'],
      summary: 'Remove foto do lembrete',
      description: `Exclui a foto.${permission('Curador ou Operador. Expedicionário só pode excluir fotos que ele enviou.')}`,
      operationId: 'removeLembreteEvidencia',
      responses: {
        204: noContent('Foto removida.'),
        ...errors(400, 401, 403, 404, 500)
      }
    }
  }
}
