import { Knex } from 'knex'

import { FotoUploadLote, TaxonUploadLote } from '@/domain/uploadLote/FotoUploadLote'
import { UploadLoteCollection } from '@/domain/uploadLote/UploadLoteCollection'
import { Either } from '@/library/either/Either'

import { CollectionError } from './error/CollectionError'

interface Dependencies {
  knex: Knex
}

interface FotoRow {
  id: number | string
  tombo_hcf: number | string
  codigo_barra: string | null
  num_barra: string | null
  caminho_foto: string | null
  updated_at: Date
  genero_id: number | string | null
  genero_nome: string | null
  especie_id: number | string | null
  especie_nome: string | null
}

export class UploadLoteCollectionKnexAdapter implements UploadLoteCollection {
  private readonly knex: Knex

  constructor({ knex }: Dependencies) {
    this.knex = knex
  }

  async findFotosByCodigos(codigos: string[]): Promise<Either<Error, FotoUploadLote[]>> {
    try {
      const rows = await this.knex('tombos_fotos as f')
        .join('tombos as t', 't.hcf', 'f.tombo_hcf')
        .leftJoin('generos as g', 'g.id', 't.genero_id')
        .leftJoin('especies as e', 'e.id', 't.especie_id')
        .where(query => {
          query.whereIn('f.codigo_barra', codigos).orWhereIn('f.num_barra', codigos)
        })
        .orderBy('f.id')
        .select([
          'f.id',
          'f.tombo_hcf',
          'f.codigo_barra',
          'f.num_barra',
          'f.caminho_foto',
          'f.updated_at',
          'g.id as genero_id',
          'g.nome as genero_nome',
          'e.id as especie_id',
          'e.nome as especie_nome'
        ]) as FotoRow[]

      const fotos: FotoUploadLote[] = []
      for (const row of rows) {
        const foto = FotoUploadLote.create({
          id: Number(row.id),
          tomboHcf: Number(row.tombo_hcf),
          codigoBarra: row.codigo_barra,
          numBarra: row.num_barra,
          caminhoFoto: row.caminho_foto,
          atualizadoEm: row.updated_at,
          genero: taxon(row.genero_id, row.genero_nome),
          especie: taxon(row.especie_id, row.especie_nome)
        })
        if (foto.left()) {
          return Either.left(foto.value)
        }
        fotos.push(foto.value)
      }

      return Either.right(fotos)
    } catch (error) {
      return Either.left(new CollectionError({ message: 'Failed to find fotos by codigos', cause: error }))
    }
  }
}

function taxon(id: number | string | null, nome: string | null): TaxonUploadLote | null {
  return id === null ? null : { id: Number(id), nome: nome ?? '' }
}
