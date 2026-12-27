const http = require('http'), fs = require('fs'), t0 = Date.now();
const html = fs.readFileSync('dist/index.html', 'utf8'), ap = fs.readFileSync('diag/autopilot.js', 'utf8');
const pre = "<head><script>if(/snd=0/.test(location.search))try{localStorage.setItem('dusty_sound','0')}catch(e){}</script>";
const i = html.lastIndexOf('</body>'), page = html.slice(0, i).replace('<head>', pre) + '<script>' + ap + '</script>' + html.slice(i);
http.createServer((q, r) => {
  if (q.method === 'POST') { let b = ''; q.on('data', (c) => (b += c)); q.on('end', () => { fs.appendFileSync('out/page.log', Math.round((Date.now() - t0) / 1000) + 's ' + b + '\n'); r.end('ok'); }); return; }
  if (!q.url.startsWith('/game')) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', 'text/html; charset=utf-8'); r.setHeader('cache-control', 'no-store'); r.end(page);
}).listen(8099);
