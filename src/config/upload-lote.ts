import { resolve } from 'node:path'

const maxFileSizeMb = Number(process.env.UPLOAD_LOTE_MAX_FILE_SIZE_MB ?? 50)
const validMaxFileSizeMb = Number.isFinite(maxFileSizeMb) && maxFileSizeMb > 0

export const UPLOAD_LOTE_MAX_FILE_SIZE_BYTES = Math.floor(
  (validMaxFileSizeMb ? maxFileSizeMb : 50) * 1_000_000
)
export const UPLOAD_LOTE_MAX_PIXELS = Number(process.env.UPLOAD_LOTE_MAX_PIXELS ?? 50_000_000)
export const UPLOAD_LOTE_PREVIEW_MAX_DIMENSION = Number(process.env.UPLOAD_LOTE_PREVIEW_MAX_DIMENSION ?? 2500)
export const UPLOAD_LOTE_PREVIEW_QUALITY = Number(process.env.UPLOAD_LOTE_PREVIEW_QUALITY ?? 85)
export const UPLOAD_LOTE_PROCESS_TIMEOUT_MS = Number(process.env.UPLOAD_LOTE_PROCESS_TIMEOUT_MS ?? 30_000)

export function getUploadLoteStorageDirectory(): string {
  const storage = process.env.STORAGE_PATH ?? './uploads'
  return resolve(storage)
}
