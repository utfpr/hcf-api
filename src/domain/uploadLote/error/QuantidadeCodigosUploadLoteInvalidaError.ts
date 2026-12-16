import { BaseError } from '@/library/BaseError'

export class QuantidadeCodigosUploadLoteInvalidaError extends BaseError {
  readonly recebidos: number
  readonly maximo: number

  constructor(params: { recebidos: number; maximo: number }) {
    super({ message: `Informe de 1 a ${params.maximo} códigos` })
    this.recebidos = params.recebidos
    this.maximo = params.maximo
  }
}
