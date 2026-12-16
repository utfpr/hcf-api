import { randomBytes } from 'node:crypto'
import {
  mkdtemp, readFile, rm, writeFile
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import {
  afterEach, describe, expect, test
} from 'vitest'

import { FotografiaUploadLoteFormatoError } from '@/domain/uploadLote/error/FotografiaUploadLoteFormatoError'
import { FotografiaUploadLotePixelsError } from '@/domain/uploadLote/error/FotografiaUploadLotePixelsError'
import { FotografiaUploadLoteProcessamentoError } from '@/domain/uploadLote/error/FotografiaUploadLoteProcessamentoError'
import { FotografiaUploadLotePublicacaoError } from '@/domain/uploadLote/error/FotografiaUploadLotePublicacaoError'
import { FotografiaUploadLoteTamanhoError } from '@/domain/uploadLote/error/FotografiaUploadLoteTamanhoError'
import { SharpFotografiaUploadLoteAdapter } from '@/infrastructure/SharpFotografiaUploadLoteAdapter'

const diretorios: string[] = []

async function criaDiretorio(): Promise<string> {
  const diretorio = await mkdtemp(path.join(tmpdir(), 'hcf-jpeg-test-'))
  diretorios.push(diretorio)
  return diretorio
}

async function criaJpeg(
  width = 400,
  height = 300,
  options: { orientation?: number; format?: 'jpeg' | 'png' } = {}
): Promise<Buffer> {
  let pipeline = sharp({
    create: {
      width,
      height,
      channels: 3,
      background: {
        r: 35, g: 120, b: 65
      }
    }
  })

  if (options.orientation !== undefined) {
    pipeline = pipeline.withMetadata({ orientation: options.orientation })
  }

  if (options.format === 'png') {
    return pipeline.png().toBuffer()
  }

  return pipeline.jpeg({ quality: 90 }).toBuffer()
}

afterEach(async () => {
  await Promise.all(diretorios.splice(0).map(diretorio => rm(diretorio, { recursive: true, force: true })))
})

describe('SharpFotografiaUploadLoteAdapter', () => {
  test('processa fotografia real entre 20 e 50 MB dentro dos limites documentados', async () => {
    const storage = await criaDiretorio()
    const adapter = new SharpFotografiaUploadLoteAdapter({
      storageDirectory: storage,
      previewMaxDimension: 2500,
      previewQuality: 85,
      timeoutMs: 30_000
    })

    const largura = 4000
    const altura = 4000
    const pixels = Buffer.alloc(largura * altura * 3)
    randomBytes(pixels.length).copy(pixels)

    const jpeg = await sharp(pixels, {
      raw: {
        width: largura, height: altura, channels: 3
      }
    }).jpeg({ quality: 100 }).toBuffer()

    expect(jpeg.byteLength).toBeGreaterThanOrEqual(20_000_000)
    expect(jpeg.byteLength).toBeLessThanOrEqual(50_000_000)

    const antes = process.memoryUsage().rss
    const inicio = Date.now()
    const result = await adapter.processa({
      codigo: 'HCF000049333',
      nomeOriginal: 'foto-grande.jpg',
      conteudo: jpeg
    })
    const tempoMs = Date.now() - inicio
    const memoriaDoTeste = process.memoryUsage().rss - antes

    expect(result.right()).toBe(true)
    expect(tempoMs).toBeLessThanOrEqual(30_000)
    expect(memoriaDoTeste).toBeLessThan(1_500_000_000)
    expect(largura * altura).toBeLessThanOrEqual(50_000_000)
  })

  test('processa JPEG válido, preserva o original e cria a preview JPEG com suffixo', async () => {
    const storage = await criaDiretorio()
    const adapter = new SharpFotografiaUploadLoteAdapter({ storageDirectory: storage })
    const original = await criaJpeg(400, 300)

    const result = await adapter.processa({
      codigo: 'HCF000049322',
      nomeOriginal: 'foto-original.jpg',
      conteudo: original
    })

    expect(result.right()).toBe(true)
    if (result.left()) throw result.value

    expect(result.value.original.arquivo).toBe('foto-original.jpg')
    expect(result.value.original.tamanho).toBe(original.byteLength)
    expect(result.value.original.sha256).toMatch(/^[0-9a-f]{64}$/)
    expect(result.value.preview.arquivo).toBe('HCF000049322-preview.JPG')

    expect(await readFile(path.join(storage, 'foto-original.jpg'))).toEqual(original)

    const preview = await readFile(path.join(storage, 'HCF000049322-preview.JPG'))
    const metadata = await sharp(preview).metadata()
    expect(metadata.format).toBe('jpeg')
    expect(metadata.width).toBeLessThanOrEqual(2500)
    expect(metadata.height).toBeLessThanOrEqual(2500)
  })

  test('preserva EXIF/posição visual aplicando orientação na preview', async () => {
    const storage = await criaDiretorio()
    const adapter = new SharpFotografiaUploadLoteAdapter({ storageDirectory: storage, previewMaxDimension: 250 })
    const original = await criaJpeg(100, 50, { orientation: 6 })

    const result = await adapter.processa({
      codigo: 'HCF000049323',
      nomeOriginal: 'orientada.jpg',
      conteudo: original
    })

    expect(result.right()).toBe(true)
    if (result.left()) throw result.value

    expect(result.value.preview.largura).toBe(50)
    expect(result.value.preview.altura).toBe(100)
  })

  test('não amplia imagem menor que a dimensão máxima da preview', async () => {
    const storage = await criaDiretorio()
    const adapter = new SharpFotografiaUploadLoteAdapter({ storageDirectory: storage, previewMaxDimension: 2500 })
    const original = await criaJpeg(120, 80)

    const result = await adapter.processa({
      codigo: 'HCF000049324',
      conteudo: original
    })

    expect(result.right()).toBe(true)
    if (result.left()) throw result.value

    expect(result.value.preview.largura).toBe(120)
    expect(result.value.preview.altura).toBe(80)
  })

  test('rejeita arquivo acima do limite decimal de 50 MB', async () => {
    const storage = await criaDiretorio()
    const adapter = new SharpFotografiaUploadLoteAdapter({ storageDirectory: storage, maxFileSizeBytes: 50_000_000 })

    const result = await adapter.processa({
      codigo: 'HCF000049325',
      conteudo: Buffer.alloc(50_000_001)
    })

    expect(result.value).toBeInstanceOf(FotografiaUploadLoteTamanhoError)
  })

  test('rejeita conteúdo falso com nome e extensão de JPEG', async () => {
    const storage = await criaDiretorio()
    const adapter = new SharpFotografiaUploadLoteAdapter({ storageDirectory: storage })

    const result = await adapter.processa({
      codigo: 'HCF000049327',
      nomeOriginal: 'foto.jpg',
      conteudo: Buffer.from('não é uma imagem', 'utf8')
    })

    expect(result.value).toBeInstanceOf(FotografiaUploadLoteFormatoError)
  })

  test('rejeita PNG mesmo que o nome da origem diga JPEG', async () => {
    const storage = await criaDiretorio()
    const adapter = new SharpFotografiaUploadLoteAdapter({ storageDirectory: storage })

    const result = await adapter.processa({
      codigo: 'HCF000049328',
      nomeOriginal: 'foto.jpg',
      conteudo: await criaJpeg(100, 80, { format: 'png' })
    })

    expect(result.value).toBeInstanceOf(FotografiaUploadLoteFormatoError)
  })

  test('rejeita JPEG truncado', async () => {
    const storage = await criaDiretorio()
    const adapter = new SharpFotografiaUploadLoteAdapter({ storageDirectory: storage })
    const jpeg = await criaJpeg(300, 200)

    const result = await adapter.processa({
      codigo: 'HCF000049329',
      conteudo: jpeg.subarray(0, jpeg.byteLength - 20)
    })

    expect(result.value).toBeInstanceOf(FotografiaUploadLoteFormatoError)
  })

  test('rejeita imagem acima do limite de pixels', async () => {
    const storage = await criaDiretorio()
    const adapter = new SharpFotografiaUploadLoteAdapter({ storageDirectory: storage, maxPixels: 100 })

    const result = await adapter.processa({
      codigo: 'HCF000049330',
      conteudo: await criaJpeg(20, 20)
    })

    expect(result.value).toBeInstanceOf(FotografiaUploadLotePixelsError)
  })

  test('não sobrescreve original com outro conteúdo', async () => {
    const storage = await criaDiretorio()
    const adapter = new SharpFotografiaUploadLoteAdapter({ storageDirectory: storage })
    const primeiro = await criaJpeg(100, 100)

    const entrada = await adapter.processa({
      codigo: 'HCF000049331',
      nomeOriginal: 'conflito.jpg',
      conteudo: primeiro
    })
    expect(entrada.right()).toBe(true)

    const diferente = await sharp({
      create: {
        width: 100,
        height: 100,
        channels: 3,
        background: {
          r: 180, g: 20, b: 20
        }
      }
    }).jpeg({ quality: 90 }).toBuffer()

    const conflito = await adapter.processa({
      codigo: 'HCF000049331',
      nomeOriginal: 'conflito.jpg',
      conteudo: diferente
    })

    expect(conflito.value).toBeInstanceOf(FotografiaUploadLotePublicacaoError)
  })

  test('retorna falha de publicação quando o diretório de storage não pode ser criado', async () => {
    const storage = await criaDiretorio()
    const caminhoArquivo = path.join(storage, 'nao-e-diretorio')
    await writeFile(caminhoArquivo, 'arquivo')

    const adapter = new SharpFotografiaUploadLoteAdapter({
      storageDirectory: path.join(caminhoArquivo, 'storage')
    })

    const result = await adapter.processa({
      codigo: 'HCF000049334',
      conteudo: await criaJpeg(100, 100)
    })

    expect(result.value).toBeInstanceOf(FotografiaUploadLoteProcessamentoError)
  })

  test('retorna processamento quando excede o timeout configurado', async () => {
    const storage = await criaDiretorio()
    const adapter = new SharpFotografiaUploadLoteAdapter({
      storageDirectory: storage,
      timeoutMs: 1
    })

    const result = await adapter.processa({
      codigo: 'HCF000049335',
      conteudo: await criaJpeg(400, 300)
    })

    expect(result.value).toBeInstanceOf(FotografiaUploadLoteProcessamentoError)
  })

  test('retorna processamento ao receber interrupção antes da chamada', async () => {
    const storage = await criaDiretorio()
    const adapter = new SharpFotografiaUploadLoteAdapter({ storageDirectory: storage })
    const controller = new AbortController()
    controller.abort()

    const result = await adapter.processa({
      codigo: 'HCF000049332',
      conteudo: await criaJpeg(100, 100),
      signal: controller.signal
    })

    expect(result.value).toBeInstanceOf(FotografiaUploadLoteProcessamentoError)
  })
})
