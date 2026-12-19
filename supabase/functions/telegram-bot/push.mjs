// COPIED by tools/build.py from supabase/functions/_shared/: edit it there.
// Web push, written against the standards with nothing but built-in WebCrypto (works in Supabase Edge Functions
// and Node 20+): RFC 8291 message encryption (aes128gcm) and RFC 8292 VAPID signatures.
const te = new TextEncoder();
const subtle = () => globalThis.crypto.subtle;
export const b64u = {
  enc: (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
  dec: (s) => Uint8Array.from(atob(String(s).replace(/-/g, "+").replace(/_/g, "/") + "===".slice((String(s).length + 3) % 4)), (c) => c.charCodeAt(0)),
};
const cat = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
async function hkdf(salt, ikm, info, bytes) {
  const k = await subtle().importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await subtle().deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, bytes * 8));
}

// A new VAPID key pair. Returns { publicKey: base64url of the 65-byte point, privateJwk }.
export async function makeVapidKeys() {
  const kp = await subtle().generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  return { publicKey: b64u.enc(await subtle().exportKey("raw", kp.publicKey)), privateJwk: await subtle().exportKey("jwk", kp.privateKey) };
}

// RFC 8292: "vapid t=<signed JWT>, k=<public key>" for the push service at `endpoint`.
export async function vapidHeader(endpoint, vapid, subject = "https://memepulse2024.github.io/Cluade/") {
  const aud = new URL(endpoint).origin;
  const enc = (o) => b64u.enc(te.encode(JSON.stringify(o)));
  const unsigned = `${enc({ typ: "JWT", alg: "ES256" })}.${enc({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })}`;
  const key = await subtle().importKey("jwk", vapid.privateJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = await subtle().sign({ name: "ECDSA", hash: "SHA-256" }, key, te.encode(unsigned));   // 64 bytes r||s, as JWT wants
  return `vapid t=${unsigned}.${b64u.enc(sig)}, k=${vapid.publicKey}`;
}

// RFC 8291: encrypt `plaintext` (bytes) for a subscription's keys (p256dh, auth: base64url).
// `test` lets the RFC's own example inject the server key pair and salt.
export async function encryptPayload(plaintext, p256dh, auth, test = {}) {
  const uaPublic = b64u.dec(p256dh), authSecret = b64u.dec(auth);
  const as = test.asKeys || await subtle().generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPublic = new Uint8Array(await subtle().exportKey("raw", as.publicKey));
  const uaKey = await subtle().importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await subtle().deriveBits({ name: "ECDH", public: uaKey }, as.privateKey, 256));
  const ikm = await hkdf(authSecret, shared, cat(te.encode("WebPush: info\0"), uaPublic, asPublic), 32);
  const salt = test.salt || globalThis.crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, te.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, te.encode("Content-Encoding: nonce\0"), 12);
  const key = await subtle().importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await subtle().encrypt({ name: "AES-GCM", iv: nonce }, key, cat(plaintext, new Uint8Array([2]))));   // 0x02: last record
  const rs = new Uint8Array([0, 0, 16, 0]);   // record size 4096
  return cat(salt, rs, new Uint8Array([asPublic.length]), asPublic, ct);
}

// Send one notification. sub: { endpoint, p256dh, auth }. Returns { ok, gone, status }.
// gone = the phone has unsubscribed (404/410): the caller should forget this subscription.
export async function sendPush(sub, message, vapid, ttlSeconds = 24 * 3600) {
  const body = await encryptPayload(te.encode(JSON.stringify(message)), sub.p256dh, sub.auth);
  const r = await fetch(sub.endpoint, { signal: AbortSignal.timeout(10000),
    method: "POST",
    headers: { TTL: String(ttlSeconds), Urgency: "high", "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", Authorization: await vapidHeader(sub.endpoint, vapid) },
    body,
  });
  return { ok: r.ok, gone: r.status === 404 || r.status === 410, status: r.status };
}
