// Faz o supabase-js (que usa /rest/v1) conversar com o PostgREST local (que serve na raiz).
import http from "node:http";
http.createServer((req, res) => {
  const p = http.request({ host: "localhost", port: 3200, path: req.url.replace(/^\/rest\/v1/, ""), method: req.method, headers: { ...req.headers, host: "localhost:3200" } },
    (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
  p.on("error", (e) => { res.writeHead(502); res.end(String(e)); });
  req.pipe(p);
}).listen(3201);
