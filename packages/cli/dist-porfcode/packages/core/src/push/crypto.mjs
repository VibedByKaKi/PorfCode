import * as PushCrypto from "./crypto.mjs";
import { hkdfSync, createECDH, createCipheriv, randomBytes } from 'node:crypto';
import { none, map, liftThrowable } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const context = "OpenCode mobile notifications v2";
const agree = (server, phoneKey, id) => {
  const phone = Buffer.from(phoneKey, "base64");
  if (phone.toString("base64") !== phoneKey) return none();
  if (phone.length !== 65 || phone[0] !== 4) return none();
  return map(computeSecret(server, phone), (shared) => ({
    serverKey: server.getPublicKey("base64"),
    secret: Buffer.from(hkdfSync("sha256", shared, Buffer.from(id, "utf8"), context, 32)).toString("base64")
  }));
};
const computeSecret = liftThrowable((server, phone) => server.computeSecret(phone));
const newServerKey = () => {
  const server = createECDH("prime256v1");
  server.generateKeys();
  return server;
};
const seal = (secret, id, plaintext, nonce = randomBytes(12)) => {
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(secret, "base64"), nonce);
  cipher.setAAD(Buffer.from(`${context}:${id}`, "utf8"));
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return Buffer.concat([nonce, ciphertext, cipher.getAuthTag()]).toString("base64");
};

export { agree, context, newServerKey, seal };
