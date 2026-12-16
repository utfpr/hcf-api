import { UPLOAD_LOTE_MAX_FILE_SIZE_BYTES } from '@/config/upload-lote'
import { Either } from '@/library/either/Either'

import { CodigoFoto } from './CodigoFoto'
import { FotografiaUploadLoteTamanhoError } from './error/FotografiaUploadLoteTamanhoError'
import {
  ProcessaFotografiaUploadLoteInput,
  ProcessaFotografiaUploadLotePort,
  ResultadoProcessamentoUploadLote
} from './ProcessaFotografiaUploadLote'

interface Dependencies {
  processador: ProcessaFotografiaUploadLotePort
}

export class ProcessaFotografiaUploadLoteUseCase {
  private readonly processador: ProcessaFotografiaUploadLotePort

  constructor(dependencies: Dependencies) {
    this.processador = dependencies.processador
  }

  async execute(input: ProcessaFotografiaUploadLoteInput): Promise<Either<Error, ResultadoProcessamentoUploadLote>> {
    const codigo = CodigoFoto.create(input.codigo)
    if (codigo.left()) {
      return codigo
    }

    if (input.conteudo.byteLength > UPLOAD_LOTE_MAX_FILE_SIZE_BYTES) {
      return Either.left(new FotografiaUploadLoteTamanhoError({
        tamanho: input.conteudo.byteLength,
        limite: UPLOAD_LOTE_MAX_FILE_SIZE_BYTES
      }))
    }

    return this.processador.processa({
      codigo: codigo.value.valor,
      nomeOriginal: input.nomeOriginal,
      conteudo: input.conteudo,
      signal: input.signal
    })
  }
}
