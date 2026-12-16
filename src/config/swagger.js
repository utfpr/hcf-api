import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import swaggerJSDoc from 'swagger-jsdoc';

import definition from './swagger-legado.json';

/** Globs (relativos à raiz do projeto) com os comentários `@swagger` das rotas legadas. */
export const LEGACY_APIS = ['./src/routes/*.js'];

/** Caminho da especificação legada pré-gerada pelo build (`build.mjs`). */
export const LEGACY_SPEC_FILE = 'dist/openapi-legado.json';

/**
 * Monta a especificação OpenAPI das rotas legadas (`src/routes`).
 *
 * Em desenvolvimento os comentários `@swagger` são lidos direto do código-fonte.
 * Na imagem de produção só existe `dist/`, então é usada a especificação
 * gerada durante o build.
 *
 * @returns {object} Documento OpenAPI das rotas legadas.
 */
export function createLegacySpec() {
    if (existsSync(resolve('src/routes'))) {
        return swaggerJSDoc({ definition, apis: LEGACY_APIS });
    }

    const builtSpec = resolve(LEGACY_SPEC_FILE);
    if (existsSync(builtSpec)) {
        return JSON.parse(readFileSync(builtSpec, 'utf-8'));
    }

    return { ...definition, paths: {} };
}
