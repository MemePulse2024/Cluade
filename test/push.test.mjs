// Checks the web push code (supabase/functions/_shared/push.mjs):
//  1. RFC 8291 Appendix A: our encryption must give exactly the RFC's bytes for its example.
//  2. If the `http_ece` package is installed: it decrypts our messages (independent implementation).
//  3. VAPID: the signature verifies with the public key we publish, and the JWT has the right fields.
// Run: node test/push.test.mjs   (optionally: npm i http_ece, then NODE_PATH=... to point at it)
import assert from "node:assert";
import { createRequire } from "node:module";
import { b64u, encryptPayload, makeVapidKeys, vapidHeader } from "../supabase/functions/_shared/push.mjs";
const ok = (m) => console.log("  ✔ " + m);
const subtle = globalThis.crypto.subtle;

// ---- 1. the RFC's own example ----
const R = {
  plaintext: "When I grow up, I want to be a watermelon",
  asPrivate: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
  asPublic: "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8",
  uaPublic: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
  salt: "DGv6ra1nlYgDCS1FRnbzlw",
  auth: "BTBZMqHH6r4Tts7J_aSIgg",
  body: "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
};
const pub = b64u.dec(R.asPublic);
const jwk = { kty: "EC", crv: "P-256", d: R.asPrivate, x: b64u.enc(pub.slice(1, 33)), y: b64u.enc(pub.slice(33, 65)) };
const asKeys = { privateKey: await subtle.importKey("jwk", jwk, { name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]),
  publicKey: await subtle.importKey("raw", pub, { name: "ECDH", namedCurve: "P-256" }, true, []) };
const body = await encryptPayload(new TextEncoder().encode(R.plaintext), R.uaPublic, R.auth, { asKeys, salt: b64u.dec(R.salt) });
assert.strictEqual(b64u.enc(body), R.body);
ok("encryption matches RFC 8291's worked example byte for byte");

// ---- 2. an independent implementation decrypts it ----
let ece = null;
try { ece = createRequire(import.meta.url)("http_ece"); } catch (_) { try { ece = createRequire(process.env.ECE_FROM || "/nonexistent/")("http_ece"); } catch (_) {} }
if (ece) {
  const crypto = await import("node:crypto");
  const ua = crypto.createECDH("prime256v1"); ua.generateKeys();
  const auth = crypto.randomBytes(16);
  const msg = JSON.stringify({ title: "PLSX is above $0.0000040", body: "Now $0.0000041", url: "https://memepulse2024.github.io/Cluade/" });
  const enc = await encryptPayload(new TextEncoder().encode(msg), b64u.enc(ua.getPublicKey()), b64u.enc(auth));
  const dec = ece.decrypt(Buffer.from(enc), { version: "aes128gcm", privateKey: ua, authSecret: auth });
  assert.strictEqual(dec.toString(), msg);
  ok("the http_ece library (used by the web-push package) decrypts our notifications");
} else ok("(http_ece not installed: independent decryption check skipped)");

// ---- 3. VAPID ----
const v = await makeVapidKeys();
assert.strictEqual(b64u.dec(v.publicKey).length, 65);
const h = await vapidHeader("https://fcm.googleapis.com/fcm/send/abc123", v);
const m = h.match(/^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/);
assert(m, "header shape");
const head = JSON.parse(new TextDecoder().decode(b64u.dec(m[1]))), claims = JSON.parse(new TextDecoder().decode(b64u.dec(m[2])));
assert.strictEqual(head.alg, "ES256"); assert.strictEqual(claims.aud, "https://fcm.googleapis.com");
assert(claims.exp > Date.now() / 1000 && claims.exp <= Date.now() / 1000 + 24 * 3600); assert(/^https:|^mailto:/.test(claims.sub));
const key = await subtle.importKey("raw", b64u.dec(m[4]), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
assert(await subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, b64u.dec(m[3]), new TextEncoder().encode(`${m[1]}.${m[2]}`)));
ok("VAPID: signed with the published key, audience = the push service, expires within 24 h");
console.log("push: all checks passed");
