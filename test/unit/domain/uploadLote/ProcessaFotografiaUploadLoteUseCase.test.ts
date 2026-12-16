import {
  describe, expect, test, vi
} from 'vitest'

import { UPLOAD_LOTE_MAX_FILE_SIZE_BYTES } from '@/config/upload-lote'
import { FotografiaUploadLoteTamanhoError } from '@/domain/uploadLote/error/FotografiaUploadLoteTamanhoError'
import {
  ProcessaFotografiaUploadLotePort,
  ResultadoProcessamentoUploadLote
} from '@/domain/uploadLote/ProcessaFotografiaUploadLote'
import { ProcessaFotografiaUploadLoteUseCase } from '@/domain/uploadLote/ProcessaFotografiaUploadLoteUseCase'
import { Either } from '@/library/either/Either'

function processadorMock(): ProcessaFotografiaUploadLotePort {
  const resultado: ResultadoProcessamentoUploadLote = {
    original: {
      arquivo: 'HCF000049322', tamanho: 10, sha256: '0'.repeat(64)
    },
    preview: {
      arquivo: 'HCF000049322-preview.JPG',
      tamanho: 5,
      sha256: '1'.repeat(64),
      largura: 100,
      altura: 100
    }
  }

  return {
    processa: vi.fn().mockResolvedValue(Either.right(resultado))
  }
}

describe('ProcessaFotografiaUploadLoteUseCase', () => {
  test('aceita exatamente 50 MB decimais e encaminha ao processador', async () => {
    const processador = processadorMock()
    const useCase = new ProcessaFotografiaUploadLoteUseCase({ processador })

    const result = await useCase.execute({
      codigo: 'HCF000049322',
      conteudo: Buffer.alloc(UPLOAD_LOTE_MAX_FILE_SIZE_BYTES)
    })

    expect(result.right()).toBe(true)
    expect(processador.processa).toHaveBeenCalledTimes(1)
  })

  test('rejeita 50 MB decimais mais 1 byte antes de chamar o processador', async () => {
    const processador = processadorMock()
    const useCase = new ProcessaFotografiaUploadLoteUseCase({ processador })

    const result = await useCase.execute({
      codigo: 'HCF000049322',
      conteudo: Buffer.alloc(UPLOAD_LOTE_MAX_FILE_SIZE_BYTES + 1)
    })

    expect(result.value).toBeInstanceOf(FotografiaUploadLoteTamanhoError)
    expect(processador.processa).not.toHaveBeenCalled()
  })
})
