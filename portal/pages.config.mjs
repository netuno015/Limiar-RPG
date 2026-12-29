import { createHash } from 'node:crypto'
import defaults, { sharedModules } from './vite.config.mjs'

// A URL e a chave publicável identificam o cliente. A autorização é feita pelo PostgreSQL.
export default {
  ...defaults,
  base: '/Limiar-RPG/conta/',
  // Mantenha o nome estável no Git e invalide o cache do navegador a cada mudança.
  plugins: [sharedModules('/Limiar-RPG/assent/'), {
    name: 'limiar-pages-assets',
    apply: 'build',
    generateBundle() {
      // Os dois retornos fixos têm página própria no Pages. Só a variante
      // dinâmica com UUID de convite precisa do roteador em 404.html.
      for (const route of ['auth/callback', 'auth/recovery']) {
        this.emitFile({
          type: 'asset', fileName: route + '/index.html',
          source: `<!doctype html>
<html lang="pt-BR"><head>
<meta charset="utf-8"><meta name="referrer" content="no-referrer">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Limiar RPG · Conta</title>
<script>location.replace('/Limiar-RPG/conta/#rota=' + encodeURIComponent('/${route}' + location.search + location.hash))</script>
</head><body style="background:#101014;color:#eee">Abrindo o portal do Limiar…</body></html>
`
        })
      }
    },
    transformIndexHtml(html, { bundle }) {
      const entry = bundle['assets/portal.js']
      const styles = bundle['assets/index.css']
      if (entry?.type !== 'chunk') throw new Error('Arquivo do portal ausente no build.')
      if (styles?.type !== 'asset') throw new Error('Estilos do portal ausentes no build.')
      const version = createHash('sha256').update(entry.code).digest('hex').slice(0, 16)
      const styleVersion = createHash('sha256').update(styles.source).digest('hex').slice(0, 16)
      return html.replace('assets/portal.js"', `assets/portal.js?v=${version}"`)
        .replace('assets/index.css"', `assets/index.css?v=${styleVersion}"`)
        .replace('/editor/assent/fontes.css', '/Limiar-RPG/assent/fontes.css')
        .replace(' http://localhost:* http://127.0.0.1:*', '')
    }
  }],
  define: {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('https://yhiacxkmkpzrvqrwxufl.supabase.co'),
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify('sb_publishable_2WNpcaxPavp24M7y13yyIg_hJ2r8uVl')
  },
  build: {
    outDir: '../conta',
    emptyOutDir: false,
    rollupOptions: {
      output: {
        entryFileNames: 'assets/portal.js',
        assetFileNames: 'assets/[name][extname]'
      }
    }
  }
}
