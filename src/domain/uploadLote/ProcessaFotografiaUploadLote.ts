import { Either } from '@/library/either/Either'

export interface ProcessaFotografiaUploadLoteInput {
  codigo: string
  nomeOriginal?: string
  conteudo: Buffer
  signal?: AbortSignal
}

export interface ArquivoProcessadoUploadLote {
  arquivo: string
  tamanho: number
  sha256: string
}

export interface ResultadoProcessamentoUploadLote {
  original: ArquivoProcessadoUploadLote
  preview: ArquivoProcessadoUploadLote & {
    largura: number
    altura: number
  }
}

export interface ProcessaFotografiaUploadLotePort {
  processa(input: ProcessaFotografiaUploadLoteInput): Promise<Either<Error, ResultadoProcessamentoUploadLote>>
}
