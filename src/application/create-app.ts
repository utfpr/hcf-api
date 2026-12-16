import makeCors from 'cors'
import express from 'express'
import makeHelmet from 'helmet'
import { Knex } from 'knex'
import morgan from 'morgan'

import { ExpressApplication } from '@/infrastructure/ExpressApplication'
import { StatusCode } from '@/library/http/common'
import { Route } from '@/library/http/Router'
import { Logger } from '@/library/logger/Logger'

import { assets, upload } from '../config/directory'
import legacyErrors from '../middlewares/erros-middleware'
import { generatePreview, reportPreview } from '../reports/controller'
import { routes as createEstadoRoutes } from './estado'
import { routes as createEventoRoutes } from './evento'
import { routes as createEvidenciaRoutes } from './evidencia'
import { routes as createExpedicoesRoutes } from './expedicao'
import { routes as createFamiliaRoutes } from './familia'
import { routes as createFaseSucessionalRoutes } from './faseSucessional'
import { routes as createLembreteRoutes } from './lembrete'
import { routes as createLocalColetaRoutes } from './localColeta'
import { createDocsRouter, DOCS_PATH } from './openapi/docsRouter'
import { routes as createPaisRoutes } from './pais'
import { assertCookieSafeOrigins } from './parseCorsOrigins'
import { routes as createReinoRoutes } from './reino'
import { routes as createRelevoRoutes } from './relevo'
import { routes as createSoloRoutes } from './solo'
import { routes as createUploadLoteRoutes } from './uploadLote'
import { routes as createUsuarioSessaoRoutes } from './usuarioSessao'
import { routes as createVegetacaoRoutes } from './vegetacao'

/**
 * Parâmetros de configuração de CORS para a aplicação.
 */
interface CorsParameters {
  origins: string | string[]
  methods: string[]
  allowedHeaders: string[]
}

/**
 * Dependências e opções de inicialização da aplicação Express.
 */
interface Parameters {
  logger: Logger
  cors: CorsParameters
  knex: Knex
  legacyRouter?: unknown
}

const securityConfig = {
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' as const },
  contentSecurityPolicy: {
    directives: {
      /* eslint-disable @stylistic/quotes -- CSP keywords require single quotes inside the string */
      defaultSrc: ["'self'"],
      styleSrc: [
        "'self'",
        "'unsafe-inline'"
      ],
      scriptSrc: ["'self'"],
      imgSrc: [
        "'self'",
        'data:',
        'https:'
      ]
      /* eslint-enable @stylistic/quotes */
    }
  }
}

/**
 * Cria e configura a instância principal da aplicação Express (ExpressApplication).
 * Registra cabeçalhos de segurança (Helmet), políticas de CORS com suporte a credenciais,
 * rotas de health check, roteamento de arquivos estáticos, rotas da API v1 e roteador legado.
 *
 * @param params Parâmetros de inicialização contendo instâncias do Logger, Knex, CORS e rotas legadas.
 * @returns Instância configurada de ExpressApplication pronta para inicialização.
 */
export function createApp({
  logger, cors, knex, legacyRouter
}: Parameters) {
  const routes: Route[] = [
    ...createPaisRoutes(knex),
    ...createReinoRoutes(knex),
    ...createFamiliaRoutes(knex),
    ...createEstadoRoutes(knex),
    ...createEventoRoutes(knex),
    ...createSoloRoutes(knex),
    ...createRelevoRoutes(knex),
    ...createFaseSucessionalRoutes(knex),
    ...createVegetacaoRoutes(knex),
    ...createEvidenciaRoutes(knex),
    ...createExpedicoesRoutes(knex),
    ...createLembreteRoutes(knex),
    ...createLocalColetaRoutes(knex),
    ...createUploadLoteRoutes(knex),
    ...createUsuarioSessaoRoutes(knex)
  ]
  const uploadsStatic = express.static(upload, {
    index: false,
    redirect: false,
    setHeaders: res => {
      res.setHeader('Cache-Control', 'public, max-age=2592000, immutable')
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin')
    }
  })
  // Garante que não sejam usadas origens curinga ('*') para permitir o envio seguro de cookies HTTP-only (ex.: refresh tokens) via CORS com credentials: true.
  const origins = assertCookieSafeOrigins(cors.origins)
  const application = new ExpressApplication({ logger })

  application
    .use(makeHelmet(securityConfig))
    .use(makeCors({
      origin: origins,
      credentials: true,
      methods: cors.methods,
      allowedHeaders: cors.allowedHeaders
    }))
    .use(morgan('dev', {
      skip: req => req.url === '/health'
    }))
    .get('/health', {
      handle() {
        return Promise.resolve({
          statusCode: StatusCode.Ok,
          body: { status: 'OK' }
        })
      }
    })
    // Documentação interativa (Swagger UI) da API v1 e das rotas legadas
    .use(DOCS_PATH, createDocsRouter())
    .use(
      '/assets',
      express.static(assets, {
        index: false,
        redirect: false,
        setHeaders: res => {
          res.setHeader('Cache-Control', 'public, max-age=2592000, immutable')
          res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin')
        }
      })
    )
    .use('/uploads', uploadsStatic)
    // Em produção o nginx serve /images; aqui espelha isso para o ambiente local,
    // já que a API devolve URLs de evidência em /images/...
    .use('/images', uploadsStatic)

  const reportsRouter = express.Router()
  reportsRouter.get('/:fileName', reportPreview)
  reportsRouter.post('/:fileName', generatePreview)
  application.use('/reports', reportsRouter)

  for (const route of routes) {
    const sanitizedPath = `/api/${route.path}`.replaceAll(/\/{2,}/g, '/').replaceAll(/\/$/g, '')
    application.endpoint(route.method, sanitizedPath, route.handlers, route.middlewares)
  }

  if (legacyRouter) {
    application.use('/api', legacyRouter)
  }
  application.use(legacyErrors)

  return application
}
