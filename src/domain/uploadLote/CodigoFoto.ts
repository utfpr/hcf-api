import { Either } from '@/library/either/Either'

const FORMATO = /^HCF\d{9}$/

export class CodigoFoto {
  readonly valor: string

  private constructor(valor: string) {
    this.valor = valor
  }

  static create(valor: string): Either<Error, CodigoFoto> {
    if (!FORMATO.test(valor)) {
      return Either.left(new Error('Código de foto deve ter o prefixo HCF seguido de nove dígitos'))
    }

    return Either.right(new CodigoFoto(valor))
  }
}
