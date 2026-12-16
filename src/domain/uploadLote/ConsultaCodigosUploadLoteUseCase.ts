import { createHash } from 'node:crypto'

import { Either } from '@/library/either/Either'

import { ArquivoUploadLote } from './ArquivoUploadLote'
import { CodigoFoto } from './CodigoFoto'
import { CodigosUploadLoteInvalidosError } from './error/CodigosUploadLoteInvalidosError'
import { CodigosUploadLoteRepetidosError } from './error/CodigosUploadLoteRepetidosError'
import { QuantidadeCodigosUploadLoteInvalidaError } from './error/QuantidadeCodigosUploadLoteInvalidaError'
import { FotoUploadLote } from './FotoUploadLote'
import { ResultadoCodigoUploadLote } from './ResultadoCodigoUploadLote'
import { UploadLoteArquivo } from './UploadLoteArquivo'
import { UploadLoteCollection } from './UploadLoteCollection'

export const LIMITE_CODIGOS_UPLOAD_LOTE = 50

interface Dependencies {
  uploadLoteCollection: UploadLoteCollection
  uploadLoteArquivo: UploadLoteArquivo
}

/**
 * Revisa, sem transferir fotografias, a situação de até 50 códigos de foto
 * antes do envio individual de cada imagem.
 */
export class ConsultaCodigosUploadLoteUseCase {
  private readonly uploadLoteCollection: UploadLoteCollection
  private readonly uploadLoteArquivo: UploadLoteArquivo

  constructor(dependencies: Dependencies) {
    this.uploadLoteCollection = dependencies.uploadLoteCollection
    this.uploadLoteArquivo = dependencies.uploadLoteArquivo
  }

  async execute({ codigos }: { codigos: string[] }): Promise<Either<Error, ResultadoCodigoUploadLote[]>> {
    if (codigos.length < 1 || codigos.length > LIMITE_CODIGOS_UPLOAD_LOTE) {
      return Either.left(new QuantidadeCodigosUploadLoteInvalidaError({
        recebidos: codigos.length,
        maximo: LIMITE_CODIGOS_UPLOAD_LOTE
      }))
    }

    const invalidos = codigos.filter(codigo => CodigoFoto.create(codigo).left())
    if (invalidos.length) {
      return Either.left(new CodigosUploadLoteInvalidosError({ codigos: invalidos }))
    }

    const repetidos = [...new Set(codigos.filter((codigo, indice) => codigos.indexOf(codigo) !== indice))]
    if (repetidos.length) {
      return Either.left(new CodigosUploadLoteRepetidosError({ codigos: repetidos }))
    }

    const fotos = await this.uploadLoteCollection.findFotosByCodigos(codigos)
    if (fotos.left()) {
      return fotos
    }

    const fotosPorCodigo = agrupaPorCodigo(codigos, fotos.value)
    const referencias = [
      ...new Set(
        [...fotosPorCodigo.values()]
          .filter(grupo => grupo.length === 1)
          .map(grupo => grupo[0].imagem)
          .filter((referencia): referencia is string => referencia !== null)
      )
    ]

    const arquivos = referencias.length
      ? await this.uploadLoteArquivo.inspect(referencias)
      : Either.right(new Map<string, ArquivoUploadLote>())
    if (arquivos.left()) {
      return arquivos
    }

    return Either.right(codigos.map(codigo => classifica(codigo, fotosPorCodigo.get(codigo) ?? [], arquivos.value)))
  }
}

function agrupaPorCodigo(codigos: string[], fotos: FotoUploadLote[]): Map<string, FotoUploadLote[]> {
  const consultados = new Set(codigos)
  const grupos = new Map<string, FotoUploadLote[]>()

  for (const foto of fotos) {
    const correspondentes = new Set([foto.codigoBarra, foto.numBarra])
    for (const codigo of correspondentes) {
      if (codigo !== null && consultados.has(codigo)) {
        grupos.set(codigo, [...grupos.get(codigo) ?? [], foto])
      }
    }
  }

  return grupos
}

function classifica(
  codigo: string,
  fotos: FotoUploadLote[],
  arquivos: Map<string, ArquivoUploadLote>
): ResultadoCodigoUploadLote {
  if (fotos.length === 0) {
    return resultadoSemFoto(codigo, 'ausente', [])
  }

  if (fotos.length > 1) {
    return resultadoSemFoto(codigo, 'ambiguo', fotos.map(foto => ({ fotoId: foto.id, tomboHcf: foto.tomboHcf })))
  }

  const [foto] = fotos
  const tombo = {
    hcf: foto.tomboHcf,
    genero: foto.genero,
    especie: foto.especie
  }
  const referencia = foto.imagem

  if (referencia === null) {
    return {
      codigo,
      situacao: 'apto',
      tombo,
      imagem: null,
      revisao: geraRevisao(foto, undefined),
      inconsistencia: null,
      candidatos: []
    }
  }

  const arquivo = arquivos.get(referencia)

  return {
    codigo,
    situacao: 'imagem_existente',
    tombo,
    imagem: { arquivo: referencia, existe: arquivo !== undefined },
    revisao: geraRevisao(foto, arquivo),
    inconsistencia: arquivo === undefined ? 'arquivo_ausente' : null,
    candidatos: []
  }
}

function resultadoSemFoto(
  codigo: string,
  situacao: 'ausente' | 'ambiguo',
  candidatos: ResultadoCodigoUploadLote['candidatos']
): ResultadoCodigoUploadLote {
  return {
    codigo,
    situacao,
    tombo: null,
    imagem: null,
    revisao: null,
    inconsistencia: null,
    candidatos
  }
}

// Muda quando a linha da foto ou o arquivo em disco mudam, inclusive quando ainda não havia imagem.
function geraRevisao(foto: FotoUploadLote, arquivo: ArquivoUploadLote | undefined): string {
  return createHash('sha256')
    .update(JSON.stringify([
      foto.id,
      foto.tomboHcf,
      foto.caminhoFoto,
      foto.atualizadoEm.toISOString(),
      arquivo ? [arquivo.tamanho, arquivo.modificadoEm.getTime()] : null
    ]))
    .digest('hex')
}
