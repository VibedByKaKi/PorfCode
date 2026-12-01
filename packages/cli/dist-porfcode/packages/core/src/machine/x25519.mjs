import { createPublicKey, createPrivateKey, diffieHellman } from 'node:crypto';

const PKCS8 = Buffer.from("302e020100300506032b656e04220420", "hex");
const SPKI = Buffer.from("302a300506032b656e032100", "hex");
const privateKeyObject = (key) => createPrivateKey({ key: Buffer.concat([PKCS8, key]), format: "der", type: "pkcs8" });
const derivePublicKey = (privateKey) => new Uint8Array(
  createPublicKey(privateKeyObject(privateKey)).export({ format: "der", type: "spki" }).subarray(SPKI.length)
);
const sharedSecret = (privateKey, peerPublicKey) => {
  try {
    return new Uint8Array(
      diffieHellman({
        privateKey: privateKeyObject(privateKey),
        publicKey: createPublicKey({ key: Buffer.concat([SPKI, peerPublicKey]), format: "der", type: "spki" })
      })
    );
  } catch {
    return void 0;
  }
};

export { derivePublicKey, sharedSecret };
