import { BaseError } from '@/library/BaseError'

export class CodigosUploadLoteInvalidosError extends BaseError {
  readonly codigos: string[]

  constructor(params: { codigos: string[] }) {
    super({ message: 'Há códigos fora do formato HCF seguido de nove dígitos' })
    this.codigos = params.codigos
  }
}
