import {
  describe,
  expect,
  test
} from 'vitest'

import { createRules } from '@/library/auth/createRules'

const publicReads = [
  { action: 'read', resource: 'Pais' },
  { action: 'read', resource: 'Estado' },
  { action: 'read', resource: 'Vegetacao' },
  { action: 'read', resource: 'FaseSucessional' },
  { action: 'read', resource: 'Relevo' },
  { action: 'read', resource: 'Reino' },
  { action: 'read', resource: 'Familia' }
]

const writerRules = [
  { action: 'create', resource: 'FaseSucessional' },
  { action: 'update', resource: 'FaseSucessional' },
  { action: 'delete', resource: 'FaseSucessional' },
  { action: 'create', resource: 'Vegetacao' },
  { action: 'update', resource: 'Vegetacao' },
  { action: 'delete', resource: 'Vegetacao' },
  { action: 'create', resource: 'Solo' },
  { action: 'update', resource: 'Solo' },
  { action: 'delete', resource: 'Solo' },
  { action: 'create', resource: 'Relevo' },
  { action: 'update', resource: 'Relevo' },
  { action: 'delete', resource: 'Relevo' },
  { action: 'create', resource: 'LocalColeta' },
  { action: 'update', resource: 'LocalColeta' },
  { action: 'delete', resource: 'LocalColeta' },
  { action: 'create', resource: 'Upload' }
]

const expedicaoReads = [
  { action: 'read', resource: 'Expedicao' },
  { action: 'read', resource: 'Evento' },
  { action: 'read', resource: 'Evidencia' },
  { action: 'read', resource: 'Lembrete' }
]

const expedicaoWrites = [
  { action: 'create', resource: 'Expedicao' },
  { action: 'update', resource: 'Expedicao' },
  { action: 'delete', resource: 'Expedicao' },
  { action: 'create', resource: 'Evento' },
  { action: 'update', resource: 'Evento' },
  { action: 'delete', resource: 'Evento' },
  { action: 'create', resource: 'Evidencia' },
  { action: 'update', resource: 'Evidencia' },
  { action: 'delete', resource: 'Evidencia' },
  { action: 'create', resource: 'Lembrete' },
  { action: 'update', resource: 'Lembrete' },
  { action: 'delete', resource: 'Lembrete' }
]

describe('createRules', () => {
  test('grants Guest only public reads', () => {
    expect(createRules()).toEqual(publicReads)
    expect(createRules(undefined)).toEqual(publicReads)
  })

  test('grants public read access to Reino', () => {
    expect(createRules()).toContainEqual({ action: 'read', resource: 'Reino' })
  })

  test('grants public read access to Familia', () => {
    expect(createRules()).toContainEqual({ action: 'read', resource: 'Familia' })
  })

  test('grants curador and operador write permissions', () => {
    for (const user of [
      { id: 1, tipo_usuario_id: 1 },
      { id: 2, tipo_usuario_id: 2 }
    ]) {
      expect(createRules(user)).toEqual([
        ...publicReads,
        { action: 'read', resource: 'UsuarioSessao' },
        ...expedicaoReads,
        { action: 'read', resource: 'LocalColeta' },
        ...writerRules,
        ...expedicaoWrites
      ])
    }
  })

  test('grants other authenticated users public reads and UsuarioSessao', () => {
    for (const user of [{ id: 99, tipo_usuario_id: 99 }]) {
      expect(createRules(user)).toEqual([
        ...publicReads,
        { action: 'read', resource: 'UsuarioSessao' },
        ...expedicaoReads
      ])
    }
  })

  test('grants LocalColeta read only to legacy reader roles', () => {
    const readers = [
      1,
      2,
      3,
      4
    ]
    for (const tipo_usuario_id of readers) {
      expect(createRules({ id: tipo_usuario_id, tipo_usuario_id }))
        .toContainEqual({ action: 'read', resource: 'LocalColeta' })
    }

    expect(createRules()).not.toContainEqual({ action: 'read', resource: 'LocalColeta' })
    expect(createRules({ id: 99, tipo_usuario_id: 99 }))
      .not.toContainEqual({ action: 'read', resource: 'LocalColeta' })
  })

  test('grants LocalColeta write permissions only to curador and operador', () => {
    const writes = [
      'create',
      'update',
      'delete'
    ]
    for (const tipo_usuario_id of [1, 2]) {
      for (const action of writes) {
        expect(createRules({ id: tipo_usuario_id, tipo_usuario_id }))
          .toContainEqual({ action, resource: 'LocalColeta' })
      }
    }

    for (const tipo_usuario_id of [
      3,
      4,
      99
    ]) {
      for (const action of writes) {
        expect(createRules({ id: tipo_usuario_id, tipo_usuario_id }))
          .not.toContainEqual({ action, resource: 'LocalColeta' })
      }
    }
  })

  test('grants Upload access, shared by individual and batch flows, only to curador and operador', () => {
    for (const tipo_usuario_id of [1, 2]) {
      expect(createRules({ id: tipo_usuario_id, tipo_usuario_id }))
        .toContainEqual({ action: 'create', resource: 'Upload' })
    }

    for (const tipo_usuario_id of [
      3,
      4,
      99
    ]) {
      expect(createRules({ id: tipo_usuario_id, tipo_usuario_id }))
        .not.toContainEqual({ action: 'create', resource: 'Upload' })
    }

    expect(createRules()).not.toContainEqual({ action: 'create', resource: 'Upload' })
  })

  test('does not add a batch-specific permission', () => {
    const uploadRules = createRules({ id: 1, tipo_usuario_id: 1 }).filter(rule => rule.resource === 'Upload')

    expect(uploadRules).toEqual([{ action: 'create', resource: 'Upload' }])
  })
})
