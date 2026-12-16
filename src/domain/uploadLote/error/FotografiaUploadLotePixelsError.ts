import { BaseError } from '@/library/BaseError'

export class FotografiaUploadLotePixelsError extends BaseError {
  constructor(params: { pixels: number; limite: number }) {
    super({
      message: 'Fotografia excede o limite de pixels',
      cause: params
    })
  }
}
