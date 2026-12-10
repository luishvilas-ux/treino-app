const c = require("crypto");
const s = "super-secret-jwt-token-only-for-local-tests-123456";
const b = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const sign = (p) => { const h = b({ alg: "HS256", typ: "JWT" }), q = b(p); return `${h}.${q}.${c.createHmac("sha256", s).update(`${h}.${q}`).digest("base64url")}`; };
console.log(sign({ role: "anon", iss: "supabase", iat: 1700000000, exp: 2000000000 }));
