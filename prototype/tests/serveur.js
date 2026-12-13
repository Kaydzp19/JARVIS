/* Petit serveur local pour les tests (aucune dépendance) : node tests/serveur.js 8123 */
const http = require('http'), fs = require('fs'), path = require('path');
const racine = path.join(__dirname, '..');
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };
function demarrer(port) {
  return new Promise((ok) => {
    const s = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0].split('#')[0]);
      if (p === '/') p = '/index.html';
      const f = path.join(racine, path.normalize(p));
      if (!f.startsWith(racine) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('404'); return; }
      res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    });
    s.listen(port, '127.0.0.1', () => ok(s));
  });
}
module.exports = demarrer;
if (require.main === module) demarrer(+process.argv[2] || 8123).then(() => console.log('Serveur prêt : http://127.0.0.1:' + (+process.argv[2] || 8123)));
