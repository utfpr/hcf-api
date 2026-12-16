import {
  describe, expect, test, vi
} from 'vitest'

import { ArquivoUploadLote } from '@/domain/uploadLote/ArquivoUploadLote'
import {
  ConsultaCodigosUploadLoteUseCase, LIMITE_CODIGOS_UPLOAD_LOTE
} from '@/domain/uploadLote/ConsultaCodigosUploadLoteUseCase'
import { CodigosUploadLoteInvalidosError } from '@/domain/uploadLote/error/CodigosUploadLoteInvalidosError'
import { CodigosUploadLoteRepetidosError } from '@/domain/uploadLote/error/CodigosUploadLoteRepetidosError'
import { QuantidadeCodigosUploadLoteInvalidaError } from '@/domain/uploadLote/error/QuantidadeCodigosUploadLoteInvalidaError'
import { FotoUploadLote } from '@/domain/uploadLote/FotoUploadLote'
import { UploadLoteArquivo } from '@/domain/uploadLote/UploadLoteArquivo'
import { UploadLoteCollection } from '@/domain/uploadLote/UploadLoteCollection'
import { Either } from '@/library/either/Either'

const ATUALIZADO_EM = new Date('2026-01-10T12:00:00.000Z')

function umaFoto(overrides: Partial<Parameters<typeof FotoUploadLote.create>[0]> = {}): FotoUploadLote {
  const foto = FotoUploadLote.create({
    id: 1,
    tomboHcf: 10,
    codigoBarra: 'HCF000000001',
    numBarra: null,
    caminhoFoto: null,
    atualizadoEm: ATUALIZADO_EM,
    genero: { id: 3, nome: 'Ocotea' },
    especie: { id: 4, nome: 'Ocotea odorifera' },
    ...overrides
  })
  if (foto.left()) throw foto.value
  return foto.value
}

function umArquivo(tamanho = 100, modificadoEm = new Date('2026-01-11T00:00:00.000Z')): ArquivoUploadLote {
  const arquivo = ArquivoUploadLote.create({ tamanho, modificadoEm })
  if (arquivo.left()) throw arquivo.value
  return arquivo.value
}

function monta(options: { fotos?: FotoUploadLote[]; arquivos?: Map<string, ArquivoUploadLote> } = {}) {
  const uploadLoteCollection: UploadLoteCollection = {
    findFotosByCodigos: vi.fn().mockResolvedValue(Either.right(options.fotos ?? []))
  }
  const uploadLoteArquivo: UploadLoteArquivo = {
    inspect: vi.fn().mockResolvedValue(Either.right(options.arquivos ?? new Map()))
  }
  const useCase = new ConsultaCodigosUploadLoteUseCase({ uploadLoteCollection, uploadLoteArquivo })

  return {
    useCase, uploadLoteCollection, uploadLoteArquivo
  }
}

function codigosDe(quantidade: number): string[] {
  return Array.from({ length: quantidade }, (_, indice) => `HCF${String(indice + 1).padStart(9, '0')}`)
}

describe('ConsultaCodigosUploadLoteUseCase', () => {
  describe('entrada', () => {
    test('rejeita lista vazia e mais de 50 códigos sem consultar nada', async () => {
      const { useCase, uploadLoteCollection } = monta()

      for (const quantidade of [0, LIMITE_CODIGOS_UPLOAD_LOTE + 1]) {
        const result = await useCase.execute({ codigos: codigosDe(quantidade) })

        expect(result.value).toBeInstanceOf(QuantidadeCodigosUploadLoteInvalidaError)
        expect(result.value).toMatchObject({ recebidos: quantidade, maximo: 50 })
      }
      expect(uploadLoteCollection.findFotosByCodigos).not.toHaveBeenCalled()
    })

    test('aceita de 1 a 50 códigos', async () => {
      for (const quantidade of [1, 50]) {
        const { useCase } = monta()
        const result = await useCase.execute({ codigos: codigosDe(quantidade) })

        expect(result.right()).toBe(true)
        expect(result.value).toHaveLength(quantidade)
      }
    })

    test('rejeita códigos fora do formato HCF mais nove dígitos, listando todos', async () => {
      const { useCase, uploadLoteCollection } = monta()
      const invalidos = [
        'hcf000000001',
        'HCF12345',
        'HCF0000000001',
        ' HCF000000001',
        'HCFV00000001',
        '000000001'
      ]

      const result = await useCase.execute({ codigos: ['HCF000000002', ...invalidos] })

      expect(result.value).toBeInstanceOf(CodigosUploadLoteInvalidosError)
      expect(result.value).toMatchObject({ codigos: invalidos })
      expect(uploadLoteCollection.findFotosByCodigos).not.toHaveBeenCalled()
    })

    test('rejeita códigos repetidos, listando cada um uma vez', async () => {
      const { useCase } = monta()

      const result = await useCase.execute({
        codigos: [
          'HCF000000001',
          'HCF000000002',
          'HCF000000001',
          'HCF000000001'
        ]
      })

      expect(result.value).toBeInstanceOf(CodigosUploadLoteRepetidosError)
      expect(result.value).toMatchObject({ codigos: ['HCF000000001'] })
    })
  })

  describe('classificação', () => {
    test('preserva a ordem da consulta e os zeros à esquerda de cada código', async () => {
      const { useCase } = monta({ fotos: [umaFoto({ id: 2, codigoBarra: 'HCF000000007' })] })

      const result = await useCase.execute({
        codigos: [
          'HCF000000009',
          'HCF000000007',
          'HCF000000008'
        ]
      })

      expect(result.right() && result.value.map(item => [item.codigo, item.situacao])).toEqual([
        ['HCF000000009', 'ausente'],
        ['HCF000000007', 'apto'],
        ['HCF000000008', 'ausente']
      ])
    })

    test('código inexistente é ausente, sem tombo, imagem nem revisão', async () => {
      const { useCase } = monta()

      const result = await useCase.execute({ codigos: ['HCF000000001'] })

      expect(result.value).toEqual([
        {
          codigo: 'HCF000000001',
          situacao: 'ausente',
          tombo: null,
          imagem: null,
          revisao: null,
          inconsistencia: null,
          candidatos: []
        }
      ])
    })

    test('foto sem imagem é apta e já traz revisão e dados do tombo', async () => {
      const { useCase, uploadLoteArquivo } = monta({ fotos: [umaFoto()] })

      const result = await useCase.execute({ codigos: ['HCF000000001'] })

      expect(result.right() && result.value[0]).toMatchObject({
        situacao: 'apto',
        imagem: null,
        inconsistencia: null,
        tombo: {
          hcf: 10,
          genero: { id: 3, nome: 'Ocotea' },
          especie: { id: 4, nome: 'Ocotea odorifera' }
        }
      })
      expect(result.right() && result.value[0].revisao).toEqual(expect.any(String))
      expect(uploadLoteArquivo.inspect).not.toHaveBeenCalled()
    })

    test('taxonomia incompleta mantém o código utilizável, com gênero e espécie nulos', async () => {
      const { useCase } = monta({
        fotos: [
          umaFoto({
            id: 1, codigoBarra: 'HCF000000001', genero: null, especie: null
          }),
          umaFoto({
            id: 2, tomboHcf: 11, codigoBarra: 'HCF000000002', especie: null
          })
        ]
      })

      const result = await useCase.execute({ codigos: ['HCF000000001', 'HCF000000002'] })

      expect(result.right() && result.value.map(item => [item.situacao, item.tombo])).toEqual([
        [
          'apto',
          {
            hcf: 10, genero: null, especie: null
          }
        ],
        [
          'apto',
          {
            hcf: 11, genero: { id: 3, nome: 'Ocotea' }, especie: null
          }
        ]
      ])
    })

    test('placeholder de ausência de foto não é tratado como imagem real', async () => {
      const { useCase, uploadLoteArquivo } = monta({
        fotos: [
          umaFoto({
            id: 1, codigoBarra: 'HCF000000001', caminhoFoto: 'semFoto.png'
          }),
          umaFoto({
            id: 2, codigoBarra: 'HCF000000002', caminhoFoto: 'SEMFOTO.PNG'
          }),
          umaFoto({
            id: 3, codigoBarra: 'HCF000000003', caminhoFoto: '   '
          })
        ]
      })

      const result = await useCase.execute({
        codigos: [
          'HCF000000001',
          'HCF000000002',
          'HCF000000003'
        ]
      })

      expect(result.right() && result.value.map(item => [item.situacao, item.imagem])).toEqual([
        ['apto', null],
        ['apto', null],
        ['apto', null]
      ])
      expect(uploadLoteArquivo.inspect).not.toHaveBeenCalled()
    })

    test('foto com imagem no disco é imagem existente, inclusive a legada com extensão', async () => {
      const { useCase, uploadLoteArquivo } = monta({
        fotos: [
          umaFoto({
            id: 1, codigoBarra: 'HCF000000001', caminhoFoto: 'HCF000000001'
          }),
          umaFoto({
            id: 2, codigoBarra: 'HCF000000002', caminhoFoto: 'HCF000000002.jpg'
          })
        ],
        arquivos: new Map([['HCF000000001', umArquivo()], ['HCF000000002.jpg', umArquivo()]])
      })

      const result = await useCase.execute({ codigos: ['HCF000000001', 'HCF000000002'] })

      expect(result.right() && result.value.map(item => [
        item.situacao,
        item.imagem,
        item.inconsistencia
      ])).toEqual([
        [
          'imagem_existente',
          { arquivo: 'HCF000000001', existe: true },
          null
        ],
        [
          'imagem_existente',
          { arquivo: 'HCF000000002.jpg', existe: true },
          null
        ]
      ])
      expect(uploadLoteArquivo.inspect).toHaveBeenCalledWith(['HCF000000001', 'HCF000000002.jpg'])
    })

    test('referência a arquivo ausente é inconsistência e nunca apta', async () => {
      const { useCase } = monta({
        fotos: [umaFoto({ caminhoFoto: 'HCF000000001.jpg' })],
        arquivos: new Map()
      })

      const result = await useCase.execute({ codigos: ['HCF000000001'] })

      expect(result.right() && result.value[0]).toMatchObject({
        situacao: 'imagem_existente',
        imagem: { arquivo: 'HCF000000001.jpg', existe: false },
        inconsistencia: 'arquivo_ausente'
      })
      expect(result.right() && result.value[0].revisao).toEqual(expect.any(String))
    })

    test('código que casa com mais de uma foto é ambíguo e não associa nada', async () => {
      const { useCase, uploadLoteArquivo } = monta({
        fotos: [
          umaFoto({
            id: 1, tomboHcf: 10, codigoBarra: 'HCF000000001', caminhoFoto: 'HCF000000001'
          }),
          umaFoto({
            id: 2, tomboHcf: 11, codigoBarra: null, numBarra: 'HCF000000001'
          })
        ]
      })

      const result = await useCase.execute({ codigos: ['HCF000000001'] })

      expect(result.value).toEqual([
        {
          codigo: 'HCF000000001',
          situacao: 'ambiguo',
          tombo: null,
          imagem: null,
          revisao: null,
          inconsistencia: null,
          candidatos: [
            { fotoId: 1, tomboHcf: 10 },
            { fotoId: 2, tomboHcf: 11 }
          ]
        }
      ])
      expect(uploadLoteArquivo.inspect).not.toHaveBeenCalled()
    })

    test('duas linhas do mesmo tombo com o mesmo código também são ambíguas', async () => {
      const { useCase } = monta({
        fotos: [
          umaFoto({ id: 1, tomboHcf: 10 }),
          umaFoto({ id: 2, tomboHcf: 10 })
        ]
      })

      const result = await useCase.execute({ codigos: ['HCF000000001'] })

      expect(result.right() && result.value[0].situacao).toBe('ambiguo')
    })

    test('uma linha que casa pelos dois campos com o mesmo código não é ambígua', async () => {
      const { useCase } = monta({ fotos: [umaFoto({ codigoBarra: 'HCF000000001', numBarra: 'HCF000000001' })] })

      const result = await useCase.execute({ codigos: ['HCF000000001'] })

      expect(result.right() && result.value[0].situacao).toBe('apto')
    })
  })

  describe('revisão', () => {
    async function revisaoDe(foto: FotoUploadLote, arquivos?: Map<string, ArquivoUploadLote>): Promise<string | null> {
      const { useCase } = monta({ fotos: [foto], arquivos })
      const result = await useCase.execute({ codigos: ['HCF000000001'] })
      if (result.left()) throw result.value
      return result.value[0].revisao
    }

    test('é estável para o mesmo estado e existe mesmo quando não havia imagem', async () => {
      const primeira = await revisaoDe(umaFoto())
      const segunda = await revisaoDe(umaFoto())

      expect(primeira).toMatch(/^[0-9a-f]{64}$/)
      expect(segunda).toBe(primeira)
    })

    test('muda quando uma imagem é associada depois da consulta', async () => {
      const semImagem = await revisaoDe(umaFoto())
      const comImagem = await revisaoDe(
        umaFoto({ caminhoFoto: 'HCF000000001' }),
        new Map([['HCF000000001', umArquivo()]])
      )

      expect(comImagem).not.toBe(semImagem)
    })

    test('muda quando o registro é atualizado ou o arquivo é substituído', async () => {
      const arquivos = new Map([['HCF000000001', umArquivo(100)]])
      const base = await revisaoDe(umaFoto({ caminhoFoto: 'HCF000000001' }), arquivos)

      const registroAtualizado = await revisaoDe(
        umaFoto({ caminhoFoto: 'HCF000000001', atualizadoEm: new Date('2026-02-01T00:00:00.000Z') }),
        arquivos
      )
      const outroTamanho = await revisaoDe(
        umaFoto({ caminhoFoto: 'HCF000000001' }),
        new Map([['HCF000000001', umArquivo(101)]])
      )
      const outraData = await revisaoDe(
        umaFoto({ caminhoFoto: 'HCF000000001' }),
        new Map([['HCF000000001', umArquivo(100, new Date('2026-03-01T00:00:00.000Z'))]])
      )
      const arquivoRemovido = await revisaoDe(umaFoto({ caminhoFoto: 'HCF000000001' }), new Map())

      expect(new Set([
        base,
        registroAtualizado,
        outroTamanho,
        outraData,
        arquivoRemovido
      ]).size).toBe(5)
    })
  })

  describe('eficiência e falhas', () => {
    test('50 códigos usam uma única consulta de fotos e uma única verificação de arquivos', async () => {
      const codigos = codigosDe(LIMITE_CODIGOS_UPLOAD_LOTE)
      const fotos = codigos.map((codigo, indice) => umaFoto({
        id: indice + 1,
        tomboHcf: indice + 100,
        codigoBarra: codigo,
        caminhoFoto: indice % 2 === 0 ? codigo : null
      }))
      const arquivos = new Map(codigos.filter((_, indice) => indice % 2 === 0).map(codigo => [codigo, umArquivo()]))
      const {
        useCase, uploadLoteCollection, uploadLoteArquivo
      } = monta({ fotos, arquivos })

      const result = await useCase.execute({ codigos })

      expect(result.right() && result.value).toHaveLength(50)
      expect(uploadLoteCollection.findFotosByCodigos).toHaveBeenCalledTimes(1)
      expect(uploadLoteCollection.findFotosByCodigos).toHaveBeenCalledWith(codigos)
      expect(uploadLoteArquivo.inspect).toHaveBeenCalledTimes(1)
      expect(vi.mocked(uploadLoteArquivo.inspect).mock.calls[0][0]).toHaveLength(25)
    })

    test('propaga falha da coleção e do disco', async () => {
      const falhaColecao = new Error('banco indisponível')
      const colecao = monta()
      vi.mocked(colecao.uploadLoteCollection.findFotosByCodigos).mockResolvedValue(Either.left(falhaColecao))
      expect((await colecao.useCase.execute({ codigos: ['HCF000000001'] })).value).toBe(falhaColecao)

      const falhaDisco = new Error('disco indisponível')
      const disco = monta({ fotos: [umaFoto({ caminhoFoto: 'HCF000000001' })] })
      vi.mocked(disco.uploadLoteArquivo.inspect).mockResolvedValue(Either.left(falhaDisco))
      expect((await disco.useCase.execute({ codigos: ['HCF000000001'] })).value).toBe(falhaDisco)
    })
  })
})
