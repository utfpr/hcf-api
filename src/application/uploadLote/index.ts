import { type Knex } from 'knex'

import { authorize } from '@/application/AuthorizeMiddlewareFactory'
import { ConsultaCodigosUploadLoteUseCase } from '@/domain/uploadLote/ConsultaCodigosUploadLoteUseCase'
import { UploadLoteArquivoDiskAdapter } from '@/infrastructure/UploadLoteArquivoDiskAdapter'
import { UploadLoteCollectionKnexAdapter } from '@/infrastructure/UploadLoteCollectionKnexAdapter'
import { Method } from '@/library/http/common'
import { Route } from '@/library/http/Router'

import { ConsultaCodigosUploadLoteController } from './ConsultaCodigosUploadLoteController'

export function routes(knex: Knex): Route[] {
  const uploadLoteCollection = new UploadLoteCollectionKnexAdapter({ knex })
  const uploadLoteArquivo = new UploadLoteArquivoDiskAdapter()

  return [
    {
      handlers: [
        // Mesmo acesso do envio individual (POST /uploads): Curador e Operador.
        authorize('create', 'Upload'),
        new ConsultaCodigosUploadLoteController({
          consultaCodigosUploadLoteUseCase: new ConsultaCodigosUploadLoteUseCase({
            uploadLoteCollection,
            uploadLoteArquivo
          })
        })
      ],
      method: Method.Post,
      path: '/v1/uploads/lote/consulta'
    }
  ]
}
