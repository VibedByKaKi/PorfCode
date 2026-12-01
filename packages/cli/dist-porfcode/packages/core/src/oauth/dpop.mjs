import * as OauthDPoP from "./dpop.mjs";
import { Struct, String, Literal, decodeUnknownSync } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const algorithm = { name: "ECDSA", namedCurve: "P-256" };
const Key = Struct({
  kty: Literal("EC"),
  crv: Literal("P-256"),
  x: String,
  y: String,
  d: String
});
const key = async () => {
  const pair = await crypto.subtle.generateKey(algorithm, true, ["sign", "verify"]);
  return decodeUnknownSync(Key)(await crypto.subtle.exportKey("jwk", pair.privateKey));
};
const proof = async (input) => {
  const jwk = { kty: input.key.kty, crv: input.key.crv, x: input.key.x, y: input.key.y };
  const url = new URL(input.url);
  const claims = {
    jti: input.jti,
    htm: "POST",
    // RFC 9449: the target URI without query or fragment.
    htu: `${url.origin}${url.pathname}`,
    iat: input.iat,
    ...input.nonce ? { nonce: input.nonce } : {}
  };
  const signing = `${encode({ typ: "dpop+jwt", alg: "ES256", jwk })}.${encode(claims)}`;
  const signer = await crypto.subtle.importKey("jwk", input.key, algorithm, false, ["sign"]);
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    signer,
    new TextEncoder().encode(signing)
  );
  return `${signing}.${Buffer.from(signature).toString("base64url")}`;
};
function encode(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

export { Key, key, proof };
