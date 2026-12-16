import jwt from 'jsonwebtoken'
import { rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  test,
  vi
} from 'vitest'

import { createTestApp } from '../setup/app-factory'
import { createUsuarioAuth } from '../setup/curador-auth'
import { insertUsuarioComTipo } from '../setup/usuarios'

// A configuração de diretórios é lida na importação, então o storage temporário precisa existir antes.
const storageDir = await vi.hoisted(async () => {
  const { mkdtemp } = await import('node:fs/promises')
  const { tmpdir } = await import('node:os')
  const { join: junta } = await import('node:path')
  const dir = await mkdtemp(junta(tmpdir(), 'upload-lote-storage-'))
  process.env.STORAGE_PATH = dir
  return dir
})

const ENDPOINT = '/api/v1/uploads/lote/consulta'

type Taxon = { id: number; nome: string }
type Resultado = {
  codigo: string
  situacao: 'apto' | 'imagem_existente' | 'ausente' | 'ambiguo'
  tombo: { hcf: number; genero: Taxon | null; especie: Taxon | null } | null
  imagem: { arquivo: string; existe: boolean; url: string | null; tipo: 'preview' | 'original' | null } | null
  revisao: string | null
  inconsistencia: 'arquivo_ausente' | null
  candidatos: { foto_id: number; tombo_hcf: number }[]
}
type ErroResposta = { error: { message: string; report?: unknown } }

describe('POST /api/v1/uploads/lote/consulta', () => {
  const { agent, knex } = createTestApp()
  const base = (Date.now() % 100000) * 10
  let sequencia = 0
  let curadorHeader: { Authorization: string }
  let operadorHeader: { Authorization: string }
  let cleanupCurador: () => Promise<void>
  let cleanupOperador: () => Promise<void>

  // HCF + nove dígitos, sempre com zeros à esquerda e único dentro da execução.
  function novoCodigo(): string {
    sequencia += 1
    return `HCF${String(base + sequencia).padStart(9, '0')}`
  }

  async function insereFoto(foto: Record<string, unknown> = {}, tomboExtra: Record<string, unknown> = {}) {
    const [tombo] = await knex('tombos')
      .insert({ nome_cientifico: 'Teste upload em lote', ...tomboExtra })
      .returning<{ hcf: string }[]>('hcf')
    const [registro] = await knex('tombos_fotos')
      .insert({ tombo_hcf: tombo.hcf, ...foto })
      .returning<{ id: string }[]>('id')

    return {
      tombo: Number(tombo.hcf),
      foto: Number(registro.id),
      cleanup: async () => {
        await knex('tombos_fotos').where({ tombo_hcf: tombo.hcf }).delete()
        await knex('tombos').where({ hcf: tombo.hcf }).delete()
      }
    }
  }

  beforeAll(async () => {
    const curador = await createUsuarioAuth(knex, 1, 'Curador')
    const operador = await createUsuarioAuth(knex, 2, 'Operador')
    curadorHeader = curador.header
    operadorHeader = operador.header
    cleanupCurador = curador.cleanup
    cleanupOperador = operador.cleanup
  })

  afterAll(async () => {
    await cleanupCurador()
    await cleanupOperador()
    await rm(storageDir, { recursive: true, force: true })
    await knex.destroy()
  })

  // ---------------------------------------------------------------- autorização

  test('permite a consulta ao curador', async () => {
    const codigo = novoCodigo()
    const response = await agent.post(ENDPOINT).set(curadorHeader).send({ codigos: [codigo] }).expect(200)

    expect(response.body).toEqual([expect.objectContaining({ codigo, situacao: 'ausente' })])
  })

  test('permite a consulta ao operador, mesmo acesso do envio individual', async () => {
    const codigo = novoCodigo()
    const response = await agent.post(ENDPOINT).set(operadorHeader).send({ codigos: [codigo] }).expect(200)

    expect(response.body).toEqual([expect.objectContaining({ codigo, situacao: 'ausente' })])
  })

  test('rejeita token ausente', async () => {
    const response = await agent.post(ENDPOINT).send({ codigos: [novoCodigo()] }).expect(401)
    const body = response.body as ErroResposta

    expect(body.error.message).toMatch(/unauthorized/i)
  })

  test('rejeita token vazio', async () => {
    const response = await agent.post(ENDPOINT).set({ Authorization: 'Bearer ' }).send({ codigos: [novoCodigo()] }).expect(401)
    const body = response.body as ErroResposta

    expect(body.error.message).toMatch(/unauthorized/i)
  })

  test('rejeita token inválido', async () => {
    const token = jwt.sign({ id: 1, tipo_usuario_id: 1 }, 'segredo-diferente')
    const response = await agent.post(ENDPOINT).set({ Authorization: `Bearer ${token}` }).send({ codigos: [novoCodigo()] }).expect(401)
    const body = response.body as ErroResposta

    expect(body.error.message).toMatch(/unauthorized/i)
  })

  test('rejeita token expirado', async () => {
    const token = jwt.sign(
      {
        id: 1,
        tipo_usuario_id: 1,
        exp: Math.floor(Date.now() / 1000) - 60
      },
      process.env.JWT_SECRET as string
    )
    const response = await agent.post(ENDPOINT).set({ Authorization: `Bearer ${token}` }).send({ codigos: [novoCodigo()] }).expect(401)
    const body = response.body as ErroResposta

    expect(body.error.message).toMatch(/expired|expirado/i)
  })

  test('rejeita identificador sem revelar dados do código', async () => {
    const codigo = novoCodigo()
    const dados = await insereFoto({ codigo_barra: codigo })
    const usuario = await insertUsuarioComTipo(knex, 3)
    const token = jwt.sign({ id: usuario.id, tipo_usuario_id: 3 }, process.env.JWT_SECRET as string)

    try {
      const response = await agent.post(ENDPOINT).set({ Authorization: `Bearer ${token}` }).send({ codigos: [codigo] }).expect(403)
      const body = response.body as ErroResposta

      expect(body.error.message).toMatch(/forbidden/i)
      expect(JSON.stringify(response.body)).not.toContain(codigo)
      expect(JSON.stringify(response.body)).not.toContain(String(dados.tombo))
    } finally {
      await usuario.cleanup()
      await dados.cleanup()
    }
  })

  test('rejeita expedicionário sem revelar dados do código', async () => {
    const codigo = novoCodigo()
    const dados = await insereFoto({ codigo_barra: codigo })
    const usuario = await insertUsuarioComTipo(knex, 4)
    const token = jwt.sign({ id: usuario.id, tipo_usuario_id: 4 }, process.env.JWT_SECRET as string)

    try {
      const response = await agent.post(ENDPOINT).set({ Authorization: `Bearer ${token}` }).send({ codigos: [codigo] }).expect(403)
      const body = response.body as ErroResposta

      expect(body.error.message).toMatch(/forbidden/i)
      expect(JSON.stringify(response.body)).not.toContain(codigo)
      expect(JSON.stringify(response.body)).not.toContain(String(dados.tombo))
    } finally {
      await usuario.cleanup()
      await dados.cleanup()
    }
  })

  // ---------------------------------------------------------------- entrada

  test('retorna 400 quando a lista de códigos está vazia', async () => {
    const response = await agent.post(ENDPOINT).set(curadorHeader).send({ codigos: [] }).expect(400)
    const body = response.body as ErroResposta

    expect(body.error.message).toMatch(/1 a 50 códigos/i)
    expect(body.error.report).toEqual({ recebidos: 0, maximo: 50 })
  })

  test('retorna 400 quando há mais de 50 códigos', async () => {
    const codigos = Array.from({ length: 51 }, novoCodigo)
    const response = await agent.post(ENDPOINT).set(curadorHeader).send({ codigos }).expect(400)
    const body = response.body as ErroResposta

    expect(body.error.message).toMatch(/1 a 50 códigos/i)
    expect(body.error.report).toEqual({ recebidos: 51, maximo: 50 })
  })

  test('aceita exatamente 50 códigos', async () => {
    const codigos = Array.from({ length: 50 }, novoCodigo)
    const response = await agent.post(ENDPOINT).set(curadorHeader).send({ codigos }).expect(200)

    expect(response.body).toHaveLength(50)
  })

  test('retorna 400 quando o corpo não tem o campo codigos', async () => {
    const response = await agent.post(ENDPOINT).set(curadorHeader).send({}).expect(400)
    const body = response.body as ErroResposta

    expect(body.error.message).toMatch(/lista de textos/i)
  })

  test('retorna 400 quando codigos não é uma lista', async () => {
    const response = await agent.post(ENDPOINT).set(curadorHeader).send({ codigos: novoCodigo() }).expect(400)
    const body = response.body as ErroResposta

    expect(body.error.message).toMatch(/lista de textos/i)
  })

  test('retorna 400 quando a lista tem item que não é texto', async () => {
    const response = await agent.post(ENDPOINT).set(curadorHeader).send({ codigos: [novoCodigo(), 123] }).expect(400)
    const body = response.body as ErroResposta

    expect(body.error.message).toMatch(/lista de textos/i)
  })

  test('retorna 400 para código com prefixo em minúsculas', async () => {
    const response = await agent.post(ENDPOINT).set(curadorHeader).send({ codigos: ['hcf000000001'] }).expect(400)
    const body = response.body as ErroResposta

    expect(body.error.message).toMatch(/fora do formato/i)
    expect(body.error.report).toEqual({ codigos_invalidos: ['hcf000000001'] })
  })

  test('retorna 400 para código com menos de nove dígitos', async () => {
    const response = await agent.post(ENDPOINT).set(curadorHeader).send({ codigos: ['HCF12345678'] }).expect(400)
    const body = response.body as ErroResposta

    expect(body.error.message).toMatch(/fora do formato/i)
    expect(body.error.report).toEqual({ codigos_invalidos: ['HCF12345678'] })
  })

  test('retorna 400 para código com mais de nove dígitos', async () => {
    const response = await agent.post(ENDPOINT).set(curadorHeader).send({ codigos: ['HCF0000000010'] }).expect(400)
    const body = response.body as ErroResposta

    expect(body.error.message).toMatch(/fora do formato/i)
    expect(body.error.report).toEqual({ codigos_invalidos: ['HCF0000000010'] })
  })

  test('retorna 400 para código de foto em vivo (HCFV), fora do formato da consulta', async () => {
    const response = await agent.post(ENDPOINT).set(curadorHeader).send({ codigos: ['HCFV00000001'] }).expect(400)
    const body = response.body as ErroResposta

    expect(body.error.message).toMatch(/fora do formato/i)
    expect(body.error.report).toEqual({ codigos_invalidos: ['HCFV00000001'] })
  })

  test('retorna 400 listando todos os códigos inválidos e ignorando os válidos', async () => {
    const valido = novoCodigo()
    const response = await agent.post(ENDPOINT).set(curadorHeader).send({
      codigos: [
        valido,
        'hcf000000001',
        'HCF123'
      ]
    }).expect(400)
    const body = response.body as ErroResposta

    expect(body.error.message).toMatch(/fora do formato/i)
    expect(body.error.report).toEqual({ codigos_invalidos: ['hcf000000001', 'HCF123'] })
  })

  test('retorna 400 listando os códigos repetidos uma única vez', async () => {
    const repetido = novoCodigo()
    const response = await agent.post(ENDPOINT).set(curadorHeader).send({
      codigos: [
        repetido,
        novoCodigo(),
        repetido,
        repetido
      ]
    }).expect(400)
    const body = response.body as ErroResposta

    expect(body.error.message).toMatch(/repetidos/i)
    expect(body.error.report).toEqual({ codigos_repetidos: [repetido] })
  })

  test('retorna 400 quando recebe conteúdo binário em multipart', async () => {
    const response = await agent.post(ENDPOINT)
      .set(curadorHeader)
      .field('codigos', novoCodigo())
      .attach('imagem', Buffer.from('conteudo-binario'), 'foto.jpg')
      .expect(400)
    const body = response.body as ErroResposta

    expect(body.error.message).toMatch(/lista de textos/i)
  })

  // ---------------------------------------------------------------- resultado por código

  test('retorna ausente para código inexistente, sem tombo, imagem nem revisão', async () => {
    const codigo = novoCodigo()
    const response = await agent.post(ENDPOINT).set(curadorHeader).send({ codigos: [codigo] }).expect(200)

    expect(response.body).toEqual([
      {
        codigo,
        situacao: 'ausente',
        tombo: null,
        imagem: null,
        revisao: null,
        inconsistencia: null,
        candidatos: []
      }
    ])
  })

  test('retorna apto para foto sem imagem, com tombo, gênero, espécie e revisão', async () => {
    const [reino] = await knex('reinos').insert({ nome: `XUPL Reino ${base}` }).returning<{ id: string }[]>('id')
    const [familia] = await knex('familias')
      .insert({ nome: `XUPL Familia ${base}`, reino_id: reino.id })
      .returning<{ id: string }[]>('id')
    const [genero] = await knex('generos')
      .insert({ nome: `XUPL Genero ${base}`, familia_id: familia.id })
      .returning<{ id: string }[]>('id')
    const [especie] = await knex('especies')
      .insert({
        nome: `XUPL Especie ${base}`,
        familia_id: familia.id,
        genero_id: genero.id
      })
      .returning<{ id: string }[]>('id')
    const codigo = novoCodigo()
    const dados = await insereFoto({ codigo_barra: codigo, caminho_foto: null }, { genero_id: genero.id, especie_id: especie.id })

    try {
      const response = await agent.post(ENDPOINT).set(curadorHeader).send({ codigos: [codigo] }).expect(200)
      const [resultado] = response.body as Resultado[]

      expect(resultado).toMatchObject({
        codigo,
        situacao: 'apto',
        imagem: null,
        inconsistencia: null,
        candidatos: [],
        tombo: {
          hcf: dados.tombo,
          genero: { id: Number(genero.id), nome: `XUPL Genero ${base}` },
          especie: { id: Number(especie.id), nome: `XUPL Especie ${base}` }
        }
      })
      expect(resultado.revisao).toMatch(/^[0-9a-f]{64}$/)
    } finally {
      await dados.cleanup()
      await knex('especies').where({ id: especie.id }).delete()
      await knex('generos').where({ id: genero.id }).delete()
      await knex('familias').where({ id: familia.id }).delete()
      await knex('reinos').where({ id: reino.id }).delete()
    }
  })

  test('retorna apto com gênero e espécie nulos quando a taxonomia está incompleta', async () => {
    const codigo = novoCodigo()
    const dados = await insereFoto({ codigo_barra: codigo })

    try {
      const response = await agent.post(ENDPOINT).set(curadorHeader).send({ codigos: [codigo] }).expect(200)
      const [resultado] = response.body as Resultado[]

      expect(resultado).toMatchObject({
        situacao: 'apto',
        tombo: {
          hcf: dados.tombo,
          genero: null,
          especie: null
        }
      })
      expect(resultado.revisao).toMatch(/^[0-9a-f]{64}$/)
    } finally {
      await dados.cleanup()
    }
  })

  test('preserva o prefixo HCF e os zeros à esquerda, na ordem consultada', async () => {
    const existente = novoCodigo()
    const ausente = novoCodigo()
    const dados = await insereFoto({ codigo_barra: existente })

    try {
      const response = await agent.post(ENDPOINT).set(curadorHeader).send({ codigos: [ausente, existente] }).expect(200)
      const resultados = response.body as Resultado[]

      expect(existente).toMatch(/^HCF00\d{7}$/)
      expect(resultados.map(item => [item.codigo, item.situacao])).toEqual([
        [ausente, 'ausente'],
        [existente, 'apto']
      ])
    } finally {
      await dados.cleanup()
    }
  })

  test('encontra a foto pelo num_barra gravado pelo envio individual', async () => {
    const codigo = novoCodigo()
    const dados = await insereFoto({ codigo_barra: codigo, num_barra: codigo })

    try {
      const response = await agent.post(ENDPOINT).set(curadorHeader).send({ codigos: [codigo] }).expect(200)
      const [resultado] = response.body as Resultado[]

      expect(resultado).toMatchObject({ situacao: 'apto', tombo: { hcf: dados.tombo } })
    } finally {
      await dados.cleanup()
    }
  })

  test('não trata o placeholder semFoto.png como imagem real', async () => {
    const codigo = novoCodigo()
    const dados = await insereFoto({ codigo_barra: codigo, caminho_foto: 'semFoto.png' })
    await writeFile(join(storageDir, 'semFoto.png'), 'placeholder')

    try {
      const response = await agent.post(ENDPOINT).set(curadorHeader).send({ codigos: [codigo] }).expect(200)
      const [resultado] = response.body as Resultado[]

      expect(resultado).toMatchObject({
        situacao: 'apto',
        imagem: null,
        inconsistencia: null
      })
    } finally {
      await dados.cleanup()
    }
  })

  test('retorna imagem_existente com preview preferido quando o arquivo existe', async () => {
    const codigo = novoCodigo()
    const dados = await insereFoto({ codigo_barra: codigo, caminho_foto: codigo })
    await writeFile(join(storageDir, codigo), 'imagem')

    try {
      const response = await agent.post(ENDPOINT).set(curadorHeader).send({ codigos: [codigo] }).expect(200)
      const [resultado] = response.body as Resultado[]

      expect(resultado).toMatchObject({
        situacao: 'imagem_existente',
        inconsistencia: null,
        imagem: {
          arquivo: codigo,
          existe: true,
          tipo: 'preview',
          url: `/images/${codigo}/resize?width=320`
        }
      })
      expect(resultado.revisao).toMatch(/^[0-9a-f]{64}$/)
    } finally {
      await dados.cleanup()
    }
  })

  test('reconhece imagem legada com extensão .jpg e usa preview', async () => {
    const codigo = novoCodigo()
    const dados = await insereFoto({ codigo_barra: codigo, caminho_foto: `${codigo}.jpg` })
    await writeFile(join(storageDir, `${codigo}.jpg`), 'legada')

    try {
      const response = await agent.post(ENDPOINT).set(curadorHeader).send({ codigos: [codigo] }).expect(200)
      const [resultado] = response.body as Resultado[]

      expect(resultado).toMatchObject({
        situacao: 'imagem_existente',
        imagem: {
          arquivo: `${codigo}.jpg`,
          existe: true,
          tipo: 'preview',
          url: `/images/${codigo}.jpg/resize?width=320`
        }
      })
    } finally {
      await dados.cleanup()
    }
  })

  test('usa o original quando o formato legado não tem redimensionamento (.TIFF)', async () => {
    const codigo = novoCodigo()
    const dados = await insereFoto({ codigo_barra: codigo, caminho_foto: `${codigo}.TIFF` })
    await writeFile(join(storageDir, `${codigo}.TIFF`), 'legada')

    try {
      const response = await agent.post(ENDPOINT).set(curadorHeader).send({ codigos: [codigo] }).expect(200)
      const [resultado] = response.body as Resultado[]

      expect(resultado).toMatchObject({
        situacao: 'imagem_existente',
        imagem: {
          existe: true,
          tipo: 'original',
          url: `/images/${codigo}.TIFF`
        }
      })
    } finally {
      await dados.cleanup()
    }
  })

  test('trata referência a arquivo ausente como inconsistência e nunca como apto', async () => {
    const codigo = novoCodigo()
    const dados = await insereFoto({ codigo_barra: codigo, caminho_foto: `${codigo}.jpg` })

    try {
      const response = await agent.post(ENDPOINT).set(curadorHeader).send({ codigos: [codigo] }).expect(200)
      const [resultado] = response.body as Resultado[]

      expect(resultado).toMatchObject({
        situacao: 'imagem_existente',
        inconsistencia: 'arquivo_ausente',
        imagem: {
          arquivo: `${codigo}.jpg`,
          existe: false,
          url: null,
          tipo: null
        }
      })
      expect(resultado.revisao).toMatch(/^[0-9a-f]{64}$/)
    } finally {
      await dados.cleanup()
    }
  })

  test('trata referência fora do storage como arquivo ausente', async () => {
    const codigo = novoCodigo()
    const dados = await insereFoto({ codigo_barra: codigo, caminho_foto: '../../etc/passwd' })

    try {
      const response = await agent.post(ENDPOINT).set(curadorHeader).send({ codigos: [codigo] }).expect(200)
      const [resultado] = response.body as Resultado[]

      expect(resultado).toMatchObject({
        situacao: 'imagem_existente',
        inconsistencia: 'arquivo_ausente',
        imagem: { existe: false }
      })
    } finally {
      await dados.cleanup()
    }
  })

  test('retorna ambiguo, sem associação automática, quando o código está em duas fotos', async () => {
    const codigo = novoCodigo()
    const fotoA = await insereFoto({ codigo_barra: codigo })
    const fotoB = await insereFoto({ codigo_barra: null, num_barra: codigo })

    try {
      const response = await agent.post(ENDPOINT).set(curadorHeader).send({ codigos: [codigo] }).expect(200)

      expect(response.body).toEqual([
        {
          codigo,
          situacao: 'ambiguo',
          tombo: null,
          imagem: null,
          revisao: null,
          inconsistencia: null,
          candidatos: [
            { foto_id: fotoA.foto, tombo_hcf: fotoA.tombo },
            { foto_id: fotoB.foto, tombo_hcf: fotoB.tombo }
          ]
        }
      ])
    } finally {
      await fotoA.cleanup()
      await fotoB.cleanup()
    }
  })

  test('mantém a ambiguidade de um código isolada dos demais do lote', async () => {
    const unico = novoCodigo()
    const duplicado = novoCodigo()
    const ausente = novoCodigo()
    const fotoUnica = await insereFoto({ codigo_barra: unico })
    const duplicadaA = await insereFoto({ codigo_barra: duplicado })
    const duplicadaB = await insereFoto({ codigo_barra: duplicado })

    try {
      const response = await agent.post(ENDPOINT).set(curadorHeader).send({
        codigos: [
          duplicado,
          unico,
          ausente
        ]
      }).expect(200)
      const resultados = response.body as Resultado[]

      expect(resultados.map(item => item.situacao)).toEqual([
        'ambiguo',
        'apto',
        'ausente'
      ])
    } finally {
      await fotoUnica.cleanup()
      await duplicadaA.cleanup()
      await duplicadaB.cleanup()
    }
  })

  // ---------------------------------------------------------------- revisão

  test('mantém a mesma revisão sem mudanças e a altera quando uma imagem é associada depois', async () => {
    const codigo = novoCodigo()
    const dados = await insereFoto({ codigo_barra: codigo, caminho_foto: null })

    try {
      const primeira = await agent.post(ENDPOINT).set(curadorHeader).send({ codigos: [codigo] }).expect(200)
      const repetida = await agent.post(ENDPOINT).set(curadorHeader).send({ codigos: [codigo] }).expect(200)
      await knex('tombos_fotos').where({ id: dados.foto }).update({ caminho_foto: codigo, updated_at: knex.fn.now() })
      await writeFile(join(storageDir, codigo), 'enviada por outra pessoa')
      const depois = await agent.post(ENDPOINT).set(curadorHeader).send({ codigos: [codigo] }).expect(200)

      const [antes] = primeira.body as Resultado[]
      const [igual] = repetida.body as Resultado[]
      const [alterada] = depois.body as Resultado[]

      expect(antes.situacao).toBe('apto')
      expect(igual.revisao).toBe(antes.revisao)
      expect(alterada.situacao).toBe('imagem_existente')
      expect(alterada.revisao).not.toBe(antes.revisao)
    } finally {
      await dados.cleanup()
    }
  })

  test('altera a revisão quando o arquivo é substituído sem mudar o registro', async () => {
    const codigo = novoCodigo()
    const dados = await insereFoto({ codigo_barra: codigo, caminho_foto: codigo })
    await writeFile(join(storageDir, codigo), 'primeira')

    try {
      const antes = await agent.post(ENDPOINT).set(curadorHeader).send({ codigos: [codigo] }).expect(200)
      await writeFile(join(storageDir, codigo), 'segunda versao, maior')
      const depois = await agent.post(ENDPOINT).set(curadorHeader).send({ codigos: [codigo] }).expect(200)

      const [revisaoAntes] = antes.body as Resultado[]
      const [revisaoDepois] = depois.body as Resultado[]

      expect(revisaoDepois.revisao).not.toBe(revisaoAntes.revisao)
    } finally {
      await dados.cleanup()
    }
  })

  // ---------------------------------------------------------------- eficiência

  test('resolve 50 códigos com uma única consulta ao banco', async () => {
    const codigos = Array.from({ length: 50 }, novoCodigo)
    const tombos = await knex('tombos')
      .insert(Array.from({ length: 40 }, () => ({ nome_cientifico: 'Teste upload em lote' })))
      .returning<{ hcf: string }[]>('hcf')
    await knex('tombos_fotos').insert(tombos.map((tombo, indice) => ({
      tombo_hcf: tombo.hcf,
      codigo_barra: codigos[indice],
      caminho_foto: indice % 2 === 0 ? codigos[indice] : null
    })))
    for (const [indice, codigo] of codigos.slice(0, 40).entries()) {
      if (indice % 2 === 0) await writeFile(join(storageDir, codigo), 'img')
    }

    const consultas: string[] = []
    const registra = (query: { sql: string }) => consultas.push(query.sql)
    knex.on('query', registra)

    try {
      const response = await agent.post(ENDPOINT).set(curadorHeader).send({ codigos }).expect(200)
      const situacoes = (response.body as Resultado[]).map(item => item.situacao)

      expect(consultas).toHaveLength(1)
      expect(situacoes.filter(situacao => situacao === 'imagem_existente')).toHaveLength(20)
      expect(situacoes.filter(situacao => situacao === 'apto')).toHaveLength(20)
      expect(situacoes.filter(situacao => situacao === 'ausente')).toHaveLength(10)
    } finally {
      knex.removeListener('query', registra)
      const hcfs = tombos.map(tombo => tombo.hcf)
      await knex('tombos_fotos').whereIn('tombo_hcf', hcfs).delete()
      await knex('tombos').whereIn('hcf', hcfs).delete()
    }
  })
})
