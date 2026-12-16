import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  writeFile
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import sharp from 'sharp'

import {
  getUploadLoteStorageDirectory,
  UPLOAD_LOTE_MAX_PIXELS,
  UPLOAD_LOTE_PREVIEW_MAX_DIMENSION,
  UPLOAD_LOTE_PREVIEW_QUALITY,
  UPLOAD_LOTE_PROCESS_TIMEOUT_MS
} from '@/config/upload-lote'
import { FotografiaUploadLoteFormatoError } from '@/domain/uploadLote/error/FotografiaUploadLoteFormatoError'
import { FotografiaUploadLotePixelsError } from '@/domain/uploadLote/error/FotografiaUploadLotePixelsError'
import { FotografiaUploadLoteProcessamentoError } from '@/domain/uploadLote/error/FotografiaUploadLoteProcessamentoError'
import { FotografiaUploadLotePublicacaoError } from '@/domain/uploadLote/error/FotografiaUploadLotePublicacaoError'
import { FotografiaUploadLoteTamanhoError } from '@/domain/uploadLote/error/FotografiaUploadLoteTamanhoError'
import {
  ProcessaFotografiaUploadLoteInput,
  ProcessaFotografiaUploadLotePort,
  ResultadoProcessamentoUploadLote
} from '@/domain/uploadLote/ProcessaFotografiaUploadLote'
import { Either } from '@/library/either/Either'

interface Dependencies {
  storageDirectory?: string
  maxFileSizeBytes?: number
  maxPixels?: number
  previewMaxDimension?: number
  previewQuality?: number
  timeoutMs?: number
}

export class SharpFotografiaUploadLoteAdapter implements ProcessaFotografiaUploadLotePort {
  private readonly storageDirectory: string
  private readonly maxFileSizeBytes: number
  private readonly maxPixels: number
  private readonly previewMaxDimension: number
  private readonly previewQuality: number
  private readonly timeoutMs: number

  constructor(dependencies: Dependencies = {}) {
    this.storageDirectory = path.resolve(dependencies.storageDirectory ?? getUploadLoteStorageDirectory())
    this.maxFileSizeBytes = dependencies.maxFileSizeBytes ?? 50_000_000
    this.maxPixels = dependencies.maxPixels ?? UPLOAD_LOTE_MAX_PIXELS
    this.previewMaxDimension = Math.max(1, dependencies.previewMaxDimension ?? UPLOAD_LOTE_PREVIEW_MAX_DIMENSION)
    this.previewQuality = Math.min(100, Math.max(1, dependencies.previewQuality ?? UPLOAD_LOTE_PREVIEW_QUALITY))
    this.timeoutMs = dependencies.timeoutMs ?? UPLOAD_LOTE_PROCESS_TIMEOUT_MS
  }

  async processa(input: ProcessaFotografiaUploadLoteInput): Promise<Either<Error, ResultadoProcessamentoUploadLote>> {
    if (input.conteudo.byteLength > this.maxFileSizeBytes) {
      return Either.left(new FotografiaUploadLoteTamanhoError({
        tamanho: input.conteudo.byteLength,
        limite: this.maxFileSizeBytes
      }))
    }

    if (!isJpegMagicBytes(input.conteudo) || !hasJpegEndMarker(input.conteudo)) {
      return Either.left(new FotografiaUploadLoteFormatoError())
    }

    let temporaryDirectory: string | undefined

    try {
      temporaryDirectory = await mkdtemp(path.join(tmpdir(), 'hcf-upload-lote-'))
      await mkdir(this.storageDirectory, { recursive: true })

      const originalName = safeOriginalName(input.codigo, input.nomeOriginal)
      const previewName = `${input.codigo}-preview.JPG`
      const temporaryOriginal = path.join(temporaryDirectory, originalName)
      const temporaryPreview = path.join(temporaryDirectory, previewName)

      await writeFile(temporaryOriginal, input.conteudo, { flag: 'wx' })

      const metadata = await sharp(input.conteudo, {
        failOn: 'truncated',
        sequentialRead: true
      }).metadata()

      if (metadata.format !== 'jpeg' || !metadata.width || !metadata.height) {
        return Either.left(new FotografiaUploadLoteFormatoError())
      }

      const pixels = metadata.width * metadata.height
      if (pixels > this.maxPixels) {
        return Either.left(new FotografiaUploadLotePixelsError({ pixels, limite: this.maxPixels }))
      }

      const previewPromise = sharp(input.conteudo, {
        failOn: 'truncated',
        sequentialRead: true,
        limitInputPixels: this.maxPixels,
        animated: false
      })
        .rotate()
        .resize({
          width: this.previewMaxDimension,
          height: this.previewMaxDimension,
          fit: 'inside',
          withoutEnlargement: true
        })
        .jpeg({ quality: this.previewQuality, mozjpeg: true })
        .toBuffer({ resolveWithObject: true })

      const processed = await withTimeout(previewPromise, this.timeoutMs, input.signal)
      await writeFile(temporaryPreview, processed.data, { flag: 'wx' })

      const published = await publish(
        this.storageDirectory,
        originalName,
        previewName,
        temporaryOriginal,
        temporaryPreview,
        input.conteudo
      )
      if (published.left()) return published

      return Either.right({
        original: {
          arquivo: originalName,
          tamanho: input.conteudo.byteLength,
          sha256: createHash('sha256').update(input.conteudo).digest('hex')
        },
        preview: {
          arquivo: previewName,
          tamanho: processed.data.byteLength,
          sha256: createHash('sha256').update(processed.data).digest('hex'),
          largura: processed.info.width,
          altura: processed.info.height
        }
      })
    } catch (error) {
      if (isSharpFormatError(error)) {
        return Either.left(new FotografiaUploadLoteFormatoError({ cause: error }))
      }
      if (isTimeoutError(error) || isAbortError(error)) {
        return Either.left(new FotografiaUploadLoteProcessamentoError({ causa: error }))
      }
      return Either.left(new FotografiaUploadLoteProcessamentoError({ causa: error }))
    } finally {
      if (temporaryDirectory) {
        await rm(temporaryDirectory, { recursive: true, force: true }).catch(() => undefined)
      }
    }
  }
}

async function publish(
  storageDirectory: string,
  originalName: string,
  previewName: string,
  temporaryOriginal: string,
  temporaryPreview: string,
  originalContent: Buffer
): Promise<Either<Error, void>> {
  const originalDestination = path.join(storageDirectory, originalName)
  const previewDestination = path.join(storageDirectory, previewName)

  try {
    try {
      const existing = await readFile(originalDestination)
      if (!existing.equals(originalContent)) {
        return Either.left(new FotografiaUploadLotePublicacaoError({
          causa: new Error('Original já existe com conteúdo diferente')
        }))
      }
    } catch (error) {
      if (!isMissingError(error)) throw error

      try {
        await copyFile(temporaryOriginal, originalDestination, constants.COPYFILE_EXCL)
      } catch (copyError) {
        if (!isExistingError(copyError)) throw copyError
        const existing = await readFile(originalDestination)
        if (!existing.equals(originalContent)) {
          return Either.left(new FotografiaUploadLotePublicacaoError({
            causa: new Error('Original já existe com conteúdo diferente')
          }))
        }
      }
    }

    await rename(temporaryPreview, previewDestination)
    return Either.right(undefined)
  } catch (error) {
    return Either.left(new FotografiaUploadLotePublicacaoError({ causa: error }))
  }
}

function hasJpegEndMarker(contents: Buffer): boolean {
  for (let index = 2; index < contents.byteLength - 1; index += 1) {
    if (contents[index] === 0xff && contents[index + 1] === 0xd9) return true
  }
  return false
}

function isJpegMagicBytes(contents: Buffer): boolean {
  return contents.byteLength >= 3
    && contents[0] === 0xff
    && contents[1] === 0xd8
    && contents[2] === 0xff
}

function safeOriginalName(code: string, originalName?: string): string {
  const selected = originalName?.trim() || code
  return path.basename(selected).replace(/[^a-zA-Z0-9_.-]/g, '-')
}

function isMissingError(error: unknown): boolean {
  return typeof error === 'object'
    && error !== null
    && 'code' in error
    && ((error as { code?: string }).code === 'ENOENT' || (error as { code?: string }).code === 'ENOTDIR')
}

function isExistingError(error: unknown): boolean {
  return typeof error === 'object'
    && error !== null
    && 'code' in error
    && (error as { code?: string }).code === 'EEXIST'
}

function isTimeoutError(error: unknown): boolean {
  return error instanceof Error && error.name === 'TimeoutError'
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError'
}

function isSharpFormatError(error: unknown): boolean {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    if (String((error as { code?: unknown }).code).startsWith('VIPS')) return true
  }
  if (!(error instanceof Error)) return false

  const message = error.message.toLowerCase()
  return message.includes('unsupported image format')
    || message.includes('unable to open image')
    || message.includes('truncated')
    || message.includes('corrupt')
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, signal?: AbortSignal): Promise<T> {
  if (signal?.aborted) {
    const error = new Error('Processamento da fotografia foi interrompido')
    error.name = 'AbortError'
    throw error
  }

  let timer: NodeJS.Timeout | undefined
  let abortListener: (() => void) | undefined

  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          const error = new Error('Tempo limite ao processar fotografia')
          error.name = 'TimeoutError'
          reject(error)
        }, timeoutMs)

        if (signal) {
          abortListener = () => {
            const error = new Error('Processamento da fotografia foi interrompido')
            error.name = 'AbortError'
            reject(error)
          }
          signal.addEventListener('abort', abortListener, { once: true })
        }
      })
    ])
  } finally {
    if (timer) clearTimeout(timer)
    if (signal && abortListener) signal.removeEventListener('abort', abortListener)
  }
}
