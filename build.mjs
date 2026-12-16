import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { build } from 'esbuild'
import { globSync } from 'glob'
import swaggerJSDoc from 'swagger-jsdoc'

rmSync('dist', { recursive: true, force: true })

const assets = globSync('src/**/*.{ejs,html,ttf,css,csv}')
const database = globSync('src/database/**/*.{ts,js}')

await build({
  entryPoints: [
    ...assets,
    ...database,
    'src/application/index.js',
  ],
  outdir: 'dist',
  outbase: 'src',
  bundle: true,
  minify: true,
  platform: 'node',
  target: 'node20',
  packages: 'external',
  loader: {
    '.ejs': 'copy',
    '.html': 'copy',
    '.ttf': 'copy',
    '.css': 'copy',
    '.csv': 'copy',
  }
})

// A imagem de produção não leva `src/`, então a especificação OpenAPI das
// rotas legadas (comentários @swagger em src/routes) é gerada aqui.
const legacyDefinition = JSON.parse(readFileSync('src/config/swagger-legado.json', 'utf-8'))
const legacySpec = swaggerJSDoc({ definition: legacyDefinition, apis: ['./src/routes/*.js'] })
writeFileSync('dist/openapi-legado.json', JSON.stringify(legacySpec))
