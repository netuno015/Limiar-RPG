import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// O Pages usa o editor da raiz. Os demais builds levam uma cópia dos mesmos
// arquivos públicos, sem incluir dados locais, o servidor Node ou segredos.
const files = new Map([['editor/index.html', new URL('../index.html', import.meta.url)]])
for (const folder of ['assent', 'assent/aba', 'assent/fontes']) {
  const root = new URL('../' + folder + '/', import.meta.url)
  for (const file of readdirSync(root)) {
    if (/^[\w.-]+\.(js|css|svg|jpg|webp|ico|png|woff2)$/.test(file) || file === 'LICENCAS.txt')
      files.set('editor/' + folder + '/' + file, new URL(file, root))
  }
}
const mime = {
  woff2: 'font/woff2',
  txt: 'text/plain',
  html: 'text/html',
  js: 'text/javascript',
  css: 'text/css',
  svg: 'image/svg+xml',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  ico: 'image/x-icon',
  png: 'image/png',
}
// Estes módulos também rodam no Node. Carregar a distribuição do navegador
// evita uma segunda cópia das regras e mantém o mesmo registro de perícias.
export function sharedModules(folder) {
  return {
    name: 'limiar-shared-modules',
    transformIndexHtml() {
      return ['origens', 'mecanicas', 'motor', 'temas', 'progressao', 'classes'].map(name => ({
        tag: 'script', attrs: { src: folder + name + '.js?v=estilos-1' }, injectTo: 'head',
      }))
    },
  }
}
export default {
  publicDir: '../assent/aba',
  server: {
    fs: {
      allow: [fileURLToPath(new URL('./', import.meta.url)), fileURLToPath(new URL('../assent', import.meta.url))],
    },
  },
  plugins: [
    sharedModules('/editor/assent/'),
    {
      name: 'limiar-editor',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const path = req.url.split('?')[0].slice(1)
          const file = files.get(path === 'editor/' ? 'editor/index.html' : path)
          if (!file) return next()
          res.setHeader('Content-Type', mime[file.pathname.split('.').at(-1)])
          res.end(readFileSync(file))
        })
      },
      generateBundle() {
        for (const [fileName, url] of files) this.emitFile({ type: 'asset', fileName, source: readFileSync(url) })
      },
    },
  ],
}
