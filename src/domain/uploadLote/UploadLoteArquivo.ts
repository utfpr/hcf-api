import { Either } from '@/library/either/Either'

import { ArquivoUploadLote } from './ArquivoUploadLote'

export interface UploadLoteArquivo {
  /** Mapeia cada referência existente em disco para seus metadados; referências ausentes ficam fora do mapa. */
  inspect(referencias: string[]): Promise<Either<Error, Map<string, ArquivoUploadLote>>>
}
