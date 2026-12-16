import { stat } from 'node:fs/promises'
import path from 'node:path'

import { storage } from '@/config/directory'
import { ArquivoUploadLote } from '@/domain/uploadLote/ArquivoUploadLote'
import { UploadLoteArquivo } from '@/domain/uploadLote/UploadLoteArquivo'
import { Either } from '@/library/either/Either'

import { InfrastructureError } from './error/InfrastructureError'

interface Dependencies {
  directory?: string
}

const AUSENTE = new Set([
  'ENOENT',
  'ENOTDIR',
  'ENAMETOOLONG'
])

export class UploadLoteArquivoDiskAdapter implements UploadLoteArquivo {
  private readonly directory: string

  constructor(dependencies: Dependencies = {}) {
    this.directory = path.resolve(dependencies.directory ?? storage)
  }

  async inspect(referencias: string[]): Promise<Either<Error, Map<string, ArquivoUploadLote>>> {
    try {
      const inspecionados = await Promise.all(referencias.map(async referencia => ({
        referencia,
        arquivo: await this.inspecionaArquivo(referencia)
      })))

      const arquivos = new Map<string, ArquivoUploadLote>()
      for (const { referencia, arquivo } of inspecionados) {
        if (arquivo.left()) {
          return Either.left(arquivo.value)
        }
        if (arquivo.value) {
          arquivos.set(referencia, arquivo.value)
        }
      }

      return Either.right(arquivos)
    } catch (error) {
      return Either.left(new InfrastructureError({ message: 'Falha ao verificar os arquivos das fotos', cause: error }))
    }
  }

  private async inspecionaArquivo(referencia: string): Promise<Either<Error, ArquivoUploadLote | undefined>> {
    const caminho = path.resolve(this.directory, referencia)
    const relativo = path.relative(this.directory, caminho)
    if (!relativo || relativo.startsWith('..') || path.isAbsolute(relativo)) {
      return Either.right(undefined)
    }

    try {
      const informacoes = await stat(caminho)
      if (!informacoes.isFile()) {
        return Either.right(undefined)
      }

      return ArquivoUploadLote.create({ tamanho: informacoes.size, modificadoEm: informacoes.mtime })
    } catch (error) {
      if (typeof error === 'object' && error !== null && AUSENTE.has((error as { code?: string }).code ?? '')) {
        return Either.right(undefined)
      }

      throw error
    }
  }
}
