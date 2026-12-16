import { BaseError } from '@/library/BaseError'

export class FotografiaUploadLoteFormatoError extends BaseError {
  constructor(params?: { cause?: unknown }) {
    super({
      message: 'O arquivo não é um JPEG real válido',
      cause: params?.cause
    })
  }
}
