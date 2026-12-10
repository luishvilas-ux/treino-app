// Convite de boas-vindas. Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { inviteMessage, whatsappLink } from "../src/lib/invite.ts";

test("whatsappLink: normaliza telefone brasileiro", () => {
  assert.match(whatsappLink("oi", "(11) 98765-4321"), /^https:\/\/wa\.me\/5511987654321\?text=oi$/);
  assert.match(whatsappLink("oi", "+55 11 98765-4321"), /wa\.me\/5511987654321\?/);
  assert.match(whatsappLink("oi", "011 98765-4321"), /wa\.me\/5511987654321\?/);
  assert.match(whatsappLink("oi", "1234"), /wa\.me\/\?text=/);
  assert.match(whatsappLink("oi", null), /wa\.me\/\?text=/);
  assert.ok(whatsappLink("a b\n&", null).endsWith("text=a%20b%0A%26"));
});

test("inviteMessage: com e sem senha", () => {
  const m = inviteMessage({ studentName: "Ana Souza", trainerName: "Luis Vilas", siteUrl: "https://x.app/", email: "ana@x.com", password: "abc12345" });
  assert.match(m, /^Olá, Ana! 👋/);
  assert.match(m, /Aqui é Luis, seu treinador/);
  assert.match(m, /Abra: https:\/\/x\.app\/login/);
  assert.match(m, /E-mail: ana@x\.com/);
  assert.match(m, /Senha: abc12345/);
  const n = inviteMessage({ studentName: "Bruno", siteUrl: "https://x.app", email: "b@x.com" });
  assert.match(n, /Esqueci minha senha/);
  assert.doesNotMatch(n, /Aqui é/);
});
