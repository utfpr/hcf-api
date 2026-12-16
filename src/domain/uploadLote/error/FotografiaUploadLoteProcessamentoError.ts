import { BaseError } from '@/library/BaseError'

export class FotografiaUploadLoteProcessamentoError extends BaseError {
  constructor(params: { causa?: unknown }) {
    super({
      message: 'Falha ao processar a fotografia',
      cause: params.causa
    })
  }
}
