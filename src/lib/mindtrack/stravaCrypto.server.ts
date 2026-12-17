const encoder = new TextEncoder();
function secret() {
  const value = process.env["STRAVA_ENCRYPTION_SECRET"];
  if (!value) throw new Error("Die sichere Strava-Speicherung ist nicht eingerichtet.");
  return encoder.encode(value);
}
async function aesKey() {
  const digest = await crypto.subtle.digest("SHA-256", secret());
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}
function encode(bytes: Uint8Array) { return btoa(String.fromCharCode(...bytes)); }
function decode(value: string) { return Uint8Array.from(atob(value), (c) => c.charCodeAt(0)); }
export async function encryptToken(token: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(), encoder.encode(token)));
  return `${encode(iv)}.${encode(encrypted)}`;
}
export async function decryptToken(value: string) {
  const [iv, encrypted] = value.split(".");
  if (!iv || !encrypted) throw new Error("Bitte verbinde Strava erneut.");
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: decode(iv) }, await aesKey(), decode(encrypted)));
}
async function signingKey() {
  return crypto.subtle.importKey("raw", secret(), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
export async function signState(userId: string, nonce: string) {
  const payload = encode(encoder.encode(JSON.stringify({ userId, nonce, expires: Date.now() + 600_000 })));
  const signature = await crypto.subtle.sign("HMAC", await signingKey(), encoder.encode(payload));
  return `${payload}.${encode(new Uint8Array(signature))}`;
}
export async function verifyState(state: string, userId: string) {
  const [payload, signature] = state.split(".");
  if (!payload || !signature || !await crypto.subtle.verify("HMAC", await signingKey(), decode(signature), encoder.encode(payload))) throw new Error("Bitte starte die Strava-Verbindung erneut.");
  const parsed = JSON.parse(new TextDecoder().decode(decode(payload))) as { userId?: unknown; expires?: unknown };
  if (parsed.userId !== userId || typeof parsed.expires !== "number" || parsed.expires < Date.now()) throw new Error("Bitte starte die Strava-Verbindung erneut.");
}