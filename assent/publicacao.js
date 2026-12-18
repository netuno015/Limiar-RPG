// Preenchido por "npm run check:public -- --ativar-pages" após verificar o servidor HTTPS.
(() => {
  const destino = '';
  if (!destino || location.hostname !== 'netuno015.github.io' || location.pathname !== '/Limiar-RPG/' && location.pathname !== '/Limiar-RPG/index.html') return;
  if (new URLSearchParams(location.search).get('local') === '1') return;
  const url = new URL(destino);
  if (url.protocol !== 'https:' || url.hostname.endsWith('.github.io')) return;
  url.hash = location.hash;
  location.replace(url);
})();
