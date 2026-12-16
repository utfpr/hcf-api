import { Either } from '@/library/either/Either'

export interface Attributes {
  tamanho: number
  modificadoEm: Date
}

export class ArquivoUploadLote {
  readonly tamanho: number
  readonly modificadoEm: Date

  private constructor(attributes: Attributes) {
    this.tamanho = attributes.tamanho
    this.modificadoEm = attributes.modificadoEm
  }

  static create(attributes: Attributes): Either<Error, ArquivoUploadLote> {
    if (!Number.isInteger(attributes.tamanho) || attributes.tamanho < 0) {
      return Either.left(new Error('Tamanho do arquivo deve ser um inteiro não negativo'))
    }

    if (Number.isNaN(attributes.modificadoEm.getTime())) {
      return Either.left(new Error('Data de modificação do arquivo é inválida'))
    }

    return Either.right(new ArquivoUploadLote(attributes))
  }
}
