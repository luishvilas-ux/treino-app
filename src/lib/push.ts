import "server-only";
import { createECDH, hkdfSync } from "node:crypto";
import webpush from "web-push";

/**
 * Chaves VAPID (identificam o app para o serviço de notificações do celular).
 *
 * Para não exigir mais uma configuração secreta na Vercel, a chave privada é
 * DERIVADA da SUPABASE_SERVICE_ROLE_KEY (que já é secreta e só existe no
 * servidor) com HKDF. Assim ela é sempre a mesma e nunca aparece em lugar
 * nenhum. Se preferir chaves próprias, defina VAPID_PUBLIC_KEY e
 * VAPID_PRIVATE_KEY (ex.: `npx web-push generate-vapid-keys`).
 */
let cached: { publicKey: string; privateKey: string } | null = null;

export function getVapidKeys() {
  if (cached) return cached;
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    cached = { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
    return cached;
  }
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) return null;
  for (let i = 0; i < 10; i++) {
    const d = Buffer.from(hkdfSync("sha256", secret, "treino-app", `vapid-p256-${i}`, 32));
    try {
      const ecdh = createECDH("prime256v1");
      ecdh.setPrivateKey(d); // falha se d estiver fora do intervalo válido (raríssimo)
      cached = { publicKey: ecdh.getPublicKey().toString("base64url"), privateKey: d.toString("base64url") };
      return cached;
    } catch {
      // tenta o próximo
    }
  }
  return null;
}

function subject() {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return host ? `https://${host}` : "https://localhost";
}

export type PushPayload = { title: string; body: string; url?: string; tag?: string };
export type StoredSubscription = { endpoint: string; p256dh: string; auth: string };

/** Envia uma notificação. Retorna "gone" quando a inscrição não existe mais (apagar do banco). */
export async function sendPush(sub: StoredSubscription, payload: PushPayload): Promise<"ok" | "gone" | "error"> {
  const keys = getVapidKeys();
  if (!keys) return "error";
  try {
    await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(payload),
      { vapidDetails: { subject: subject(), publicKey: keys.publicKey, privateKey: keys.privateKey }, TTL: 60 * 60 * 12 },
    );
    return "ok";
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return "gone";
    console.error("[push] falha ao enviar:", status ?? e);
    return "error";
  }
}
