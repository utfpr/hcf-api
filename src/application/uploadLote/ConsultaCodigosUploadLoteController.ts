import { ConsultaCodigosUploadLoteUseCase } from '@/domain/uploadLote/ConsultaCodigosUploadLoteUseCase'
import { CodigosUploadLoteInvalidosError } from '@/domain/uploadLote/error/CodigosUploadLoteInvalidosError'
import { CodigosUploadLoteRepetidosError } from '@/domain/uploadLote/error/CodigosUploadLoteRepetidosError'
import { QuantidadeCodigosUploadLoteInvalidaError } from '@/domain/uploadLote/error/QuantidadeCodigosUploadLoteInvalidaError'
import {
  HttpRequest, HttpResponse, StatusCode
} from '@/library/http/common'
import { BadRequestError } from '@/library/http/error/BadRequestError'
import { HttpError } from '@/library/http/error/HttpError'
import { InternalServerError } from '@/library/http/error/InternalServerError'
import { NextHandler, RequestHandler } from '@/library/http/Server'

import { resultadoCodigoUploadLoteBody } from './uploadLoteHttp'

interface Dependencies {
  consultaCodigosUploadLoteUseCase: ConsultaCodigosUploadLoteUseCase
}

export class ConsultaCodigosUploadLoteController implements RequestHandler {
  private readonly consultaCodigosUploadLoteUseCase: ConsultaCodigosUploadLoteUseCase

  constructor(dependencies: Dependencies) {
    this.consultaCodigosUploadLoteUseCase = dependencies.consultaCodigosUploadLoteUseCase
  }

  async handle(request: HttpRequest, _next: NextHandler): Promise<HttpResponse | HttpError> {
    const { codigos } = (request.body ?? {}) as { codigos?: unknown }
    if (!Array.isArray(codigos) || codigos.some(codigo => typeof codigo !== 'string')) {
      return new BadRequestError({ message: 'codigos deve ser uma lista de textos' })
    }

    const result = await this.consultaCodigosUploadLoteUseCase.execute({ codigos: codigos as string[] })
    if (result.left()) {
      return this.mapError(result.value)
    }

    return { statusCode: StatusCode.Ok, body: result.value.map(resultadoCodigoUploadLoteBody) }
  }

  private mapError(error: Error): HttpError {
    if (error instanceof QuantidadeCodigosUploadLoteInvalidaError) {
      return new BadRequestError({
        message: error.message,
        report: { recebidos: error.recebidos, maximo: error.maximo }
      })
    }

    if (error instanceof CodigosUploadLoteInvalidosError) {
      return new BadRequestError({ message: error.message, report: { codigos_invalidos: error.codigos } })
    }

    if (error instanceof CodigosUploadLoteRepetidosError) {
      return new BadRequestError({ message: error.message, report: { codigos_repetidos: error.codigos } })
    }

    return new InternalServerError({ message: error.message, cause: error })
  }
}
