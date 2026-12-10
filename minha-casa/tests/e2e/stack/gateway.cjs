// Gateway local (imita o Supabase): /auth/v1 -> GoTrue, /rest/v1 -> PostgREST.
const http = require("http");
const routes = [["/auth/v1", 9999], ["/rest/v1", 3001]];
http.createServer((req, res) => {
  const r = routes.find(([p]) => req.url.startsWith(p));
  if (!r) { res.writeHead(404); return res.end(); }
  const path = req.url.slice(r[0].length) || "/";
  const headers = { ...req.headers, host: `localhost:${r[1]}` };
  const up = http.request({ host: "localhost", port: r[1], path, method: req.method, headers }, (u) => {
    res.writeHead(u.statusCode, u.headers); u.pipe(res);
  });
  up.on("error", (e) => { res.writeHead(502); res.end(String(e)); });
  req.pipe(up);
}).listen(54321, () => console.log("gateway on 54321"));
