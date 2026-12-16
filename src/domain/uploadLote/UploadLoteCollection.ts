import { Either } from '@/library/either/Either'

import { FotoUploadLote } from './FotoUploadLote'

export interface UploadLoteCollection {
  /** Retorna as fotos cujo `codigo_barra` ou `num_barra` seja um dos códigos, com o tombo e a taxonomia. */
  findFotosByCodigos(codigos: string[]): Promise<Either<Error, FotoUploadLote[]>>
}
