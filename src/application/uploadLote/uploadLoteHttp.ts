import { ResultadoCodigoUploadLote } from '@/domain/uploadLote/ResultadoCodigoUploadLote'

const LARGURA_PREVIEW = 320
// O nginx só redimensiona formatos raster comuns; os demais são servidos no original.
const SEM_PREVIEW = new Set([
  '.bmp',
  '.svg',
  '.tif',
  '.tiff'
])

interface ReferenciaImagem {
  url: string
  tipo: 'preview' | 'original'
}

export interface ResultadoCodigoUploadLoteBody {
  codigo: string
  situacao: ResultadoCodigoUploadLote['situacao']
  tombo: ResultadoCodigoUploadLote['tombo']
  imagem: {
    arquivo: string
    existe: boolean
    url: string | null
    tipo: ReferenciaImagem['tipo'] | null
  } | null
  revisao: string | null
  inconsistencia: ResultadoCodigoUploadLote['inconsistencia']
  candidatos: { foto_id: number; tombo_hcf: number }[]
}

export function resultadoCodigoUploadLoteBody(resultado: ResultadoCodigoUploadLote): ResultadoCodigoUploadLoteBody {
  const referencia = resultado.imagem?.existe ? referenciaImagem(resultado.imagem.arquivo) : null

  return {
    codigo: resultado.codigo,
    situacao: resultado.situacao,
    tombo: resultado.tombo,
    imagem: resultado.imagem && {
      arquivo: resultado.imagem.arquivo,
      existe: resultado.imagem.existe,
      url: referencia?.url ?? null,
      tipo: referencia?.tipo ?? null
    },
    revisao: resultado.revisao,
    inconsistencia: resultado.inconsistencia,
    candidatos: resultado.candidatos.map(candidato => ({
      foto_id: candidato.fotoId,
      tombo_hcf: candidato.tomboHcf
    }))
  }
}

function referenciaImagem(arquivo: string): ReferenciaImagem {
  const original = `/images/${arquivo.split('/').map(encodeURIComponent).join('/')}`
  const extensao = arquivo.slice(arquivo.lastIndexOf('.')).toLowerCase()

  if (arquivo.includes('.') && SEM_PREVIEW.has(extensao)) {
    return { url: original, tipo: 'original' }
  }

  return { url: `${original}/resize?width=${LARGURA_PREVIEW}`, tipo: 'preview' }
}
