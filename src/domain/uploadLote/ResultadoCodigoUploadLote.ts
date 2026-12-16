import { TaxonUploadLote } from './FotoUploadLote'

export type SituacaoCodigoUploadLote = 'apto' | 'imagem_existente' | 'ausente' | 'ambiguo'

export interface TomboUploadLote {
  hcf: number
  genero: TaxonUploadLote | null
  especie: TaxonUploadLote | null
}

export interface ImagemAtualUploadLote {
  arquivo: string
  existe: boolean
}

export interface CandidatoUploadLote {
  fotoId: number
  tomboHcf: number
}

export interface ResultadoCodigoUploadLote {
  codigo: string
  situacao: SituacaoCodigoUploadLote
  tombo: TomboUploadLote | null
  imagem: ImagemAtualUploadLote | null
  revisao: string | null
  inconsistencia: 'arquivo_ausente' | null
  candidatos: CandidatoUploadLote[]
}
