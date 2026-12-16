import { BaseError } from '@/library/BaseError'

export class FotografiaUploadLoteTamanhoError extends BaseError {
  constructor(params: { tamanho: number; limite: number }) {
    super({
      message: `Fotografia excede o limite de ${params.limite} bytes`,
      cause: params
    })
  }
}
