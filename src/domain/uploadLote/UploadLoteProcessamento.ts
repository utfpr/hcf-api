import { UPLOAD_LOTE_MAX_FILE_SIZE_BYTES } from '@/config/upload-lote'

export const UPLOAD_LOTE_PROCESSAMENTO_DOCUMENTADO = Object.freeze({
  tamanhoMaximoBytes: UPLOAD_LOTE_MAX_FILE_SIZE_BYTES,
  tamanhoMaximoDecimalMb: UPLOAD_LOTE_MAX_FILE_SIZE_BYTES / 1_000_000,
  pixelsMaximosEntrada: 50_000_000,
  maiorDimensaoPreviewPixels: 2500,
  qualidadePreview: 85,
  timeoutMs: 30_000,
  concorrenciaRecomendadaPorProcesso: 1,
  formatoOriginal: 'mantido byte a byte',
  formatoPreview: 'JPEG',
  formatoNomePreview: '<codigo>-preview.JPG',
  semThumbnailPermanente: true
})
