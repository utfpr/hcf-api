import { Either } from '@/library/either/Either'

export interface TaxonUploadLote {
  id: number
  nome: string
}

export interface Attributes {
  id: number
  tomboHcf: number
  codigoBarra: string | null
  numBarra: string | null
  caminhoFoto: string | null
  atualizadoEm: Date
  genero: TaxonUploadLote | null
  especie: TaxonUploadLote | null
}

const PLACEHOLDER = 'semfoto.png'

export class FotoUploadLote {
  readonly id: number
  readonly tomboHcf: number
  readonly codigoBarra: string | null
  readonly numBarra: string | null
  readonly caminhoFoto: string | null
  readonly atualizadoEm: Date
  readonly genero: TaxonUploadLote | null
  readonly especie: TaxonUploadLote | null

  private constructor(attributes: Attributes) {
    this.id = attributes.id
    this.tomboHcf = attributes.tomboHcf
    this.codigoBarra = attributes.codigoBarra
    this.numBarra = attributes.numBarra
    this.caminhoFoto = attributes.caminhoFoto
    this.atualizadoEm = attributes.atualizadoEm
    this.genero = attributes.genero
    this.especie = attributes.especie
  }

  static create(attributes: Attributes): Either<Error, FotoUploadLote> {
    if (!Number.isInteger(attributes.id) || attributes.id <= 0) {
      return Either.left(new Error('id da foto deve ser um inteiro positivo'))
    }

    if (!Number.isInteger(attributes.tomboHcf) || attributes.tomboHcf <= 0) {
      return Either.left(new Error('hcf do tombo deve ser um inteiro positivo'))
    }

    if (Number.isNaN(attributes.atualizadoEm.getTime())) {
      return Either.left(new Error('Data de atualização da foto é inválida'))
    }

    const caminhoFoto = attributes.caminhoFoto?.trim() || null

    return Either.right(new FotoUploadLote({ ...attributes, caminhoFoto }))
  }

  /** Referência da imagem real; o placeholder de ausência de foto não conta como imagem. */
  get imagem(): string | null {
    if (!this.caminhoFoto) {
      return null
    }

    const nome = this.caminhoFoto.split('/').pop()?.toLowerCase()
    return nome === PLACEHOLDER ? null : this.caminhoFoto
  }
}
