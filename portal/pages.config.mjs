import { createHash } from 'node:crypto'

// A URL e a chave publicável identificam o cliente. A autorização é feita pelo PostgreSQL.
export default {
  base: '/Limiar-RPG/conta/',
  // Mantenha o nome estável no Git e invalide o cache do navegador a cada mudança.
  plugins: [{
    name: 'limiar-pages-assets',
    apply: 'build',
    transformIndexHtml(html, { bundle }) {
      const entry = bundle['assets/portal.js']
      if (entry?.type !== 'chunk') throw new Error('Arquivo do portal ausente no build.')
      const version = createHash('sha256').update(entry.code).digest('hex').slice(0, 16)
      return html.replace('assets/portal.js"', `assets/portal.js?v=${version}"`)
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
