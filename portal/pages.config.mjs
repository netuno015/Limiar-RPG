// A URL e a chave publicável identificam o cliente. A autorização é feita pelo PostgreSQL.
export default {
  base: '/Limiar-RPG/conta/',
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
