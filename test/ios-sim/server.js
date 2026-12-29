// Отдаёт сборку игры со скриптом проверки и складывает присланные кадры и журнал в out/
const http = require('http'), fs = require('fs'), t0 = Date.now(); fs.mkdirSync('out', { recursive: true });
const files = { '/game': 'dist/index.html', '/old': 'dist/old.html', '/fling': 'dist/fling.html', '/pack': 'dist/pack.html', '/merge': 'dist/merge.html', '/hub': 'dist/games.html' }, probe = fs.readFileSync(__dirname + '/probe.js', 'utf8');
const page = (f) => { const h = fs.readFileSync(f, 'utf8'), i = h.lastIndexOf('</body>'); return h.slice(0, i).replace('<head>', '<head><script>window.__log=[];for(const k of ["error","warn"]){const o=console[k];console[k]=function(){__log.push(k+": "+Array.from(arguments).join(" ").slice(0,900));o.apply(console,arguments)}};addEventListener("error",e=>__log.push("onerror: "+e.message))</script>') + '<script>' + probe + '</script>' + h.slice(i); };
http.createServer((q, r) => {
  const u = q.url.split('?')[0];
  if (q.method === 'POST') { const b = []; q.on('data', (c) => b.push(c)); q.on('end', () => { const s = Buffer.concat(b).toString(); if (u.startsWith('/img/')) fs.writeFileSync('out/' + u.slice(5).replace(/[^\w.-]/g, '_') + '.jpg', Buffer.from(s.split(',')[1] || '', 'base64')); else fs.appendFileSync('out/log.txt', Math.round((Date.now() - t0) / 1000) + 's ' + s + '\n'); r.end('ok'); }); return; }
  if (!files[u]) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', 'text/html; charset=utf-8'); r.setHeader('cache-control', 'no-store'); r.end(page(files[u]));
}).listen(8099);
