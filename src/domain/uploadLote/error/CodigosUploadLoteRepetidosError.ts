import { BaseError } from '@/library/BaseError'

export class CodigosUploadLoteRepetidosError extends BaseError {
  readonly codigos: string[]

  constructor(params: { codigos: string[] }) {
    super({ message: 'Há códigos repetidos na consulta' })
    this.codigos = params.codigos
  }
}
