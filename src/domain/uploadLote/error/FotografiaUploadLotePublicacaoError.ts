import { BaseError } from '@/library/BaseError'

export class FotografiaUploadLotePublicacaoError extends BaseError {
  constructor(params: { causa?: unknown }) {
    super({
      message: 'Falha ao publicar o original ou a preview da fotografia',
      cause: params.causa
    })
  }
}
