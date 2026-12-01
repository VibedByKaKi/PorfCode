import * as Noise from "./noise.mjs";
import { randomBytes, createHash, createCipheriv, createDecipheriv, createHmac } from 'node:crypto';
import { derivePublicKey, sharedSecret } from './x25519.mjs';
import { succeed, gen, fail, isFailure, map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';

const PROTOCOL_NAME = "Noise_XX_25519_AESGCM_SHA256";
const DHLEN = 32;
const HASHLEN = 32;
const TAGLEN = 16;
const MAX_MESSAGE = 65535;
const MAX_NONCE = 2n ** 64n - 1n;
const EMPTY = new Uint8Array(0);
const PATTERN = [["e"], ["e", "ee", "s", "es"], ["s", "se"]];
const wrongStep = fail("WrongStep");
const badMessage = fail("BadMessage");
const tooLong = fail("TooLong");
const badKey = fail("BadKey");
const badNonce = fail("BadNonce");
const generateKeyPair = () => derive(new Uint8Array(randomBytes(DHLEN)));
const handshake = (options) => {
  const keys = options.ephemeral ? [options.static, options.ephemeral] : [options.static];
  if (!keys.every((pair) => pair.publicKey.length === DHLEN && pair.privateKey.length === DHLEN)) return badKey;
  const initiator = options.initiator;
  const s = copyKeyPair(options.static);
  const e = options.ephemeral ? copyKeyPair(options.ephemeral) : generateKeyPair();
  let h = new Uint8Array(HASHLEN);
  h.set(Buffer.from(PROTOCOL_NAME));
  let ck = h;
  let cipher = cipherState(void 0);
  let re;
  let rs;
  let step = 0;
  let taken = false;
  let failed = false;
  const mixHash = (data) => {
    h = new Uint8Array(createHash("sha256").update(h).update(data).digest());
  };
  const mixKey = (inputKeyMaterial) => {
    const [chainingKey, tempK] = hkdf(ck, inputKeyMaterial);
    ck = chainingKey;
    cipher = cipherState(tempK);
  };
  const encryptAndHash = (plaintext) => map(cipher.encryptWithAd(h, plaintext), (ciphertext) => {
    mixHash(ciphertext);
    return ciphertext;
  });
  const decryptAndHash = (ciphertext) => map(cipher.decryptWithAd(h, ciphertext), (plaintext) => {
    mixHash(ciphertext);
    return plaintext;
  });
  const mixDh = (token) => {
    const local = initiator ? token[0] : token[1];
    const remote = initiator ? token[1] : token[0];
    const remoteKey = remote === "e" ? re : rs;
    if (remoteKey === void 0) return badMessage;
    return map(dh(local === "e" ? e : s, remoteKey), mixKey);
  };
  const turn = (writing) => !failed && step < PATTERN.length && step % 2 === 0 === (initiator === writing);
  const guard = (result) => {
    if (isFailure(result)) failed = true;
    return result;
  };
  mixHash(options.prologue);
  return succeed({
    /** Section 5.3 WriteMessage: the next handshake message, carrying `payload`. */
    write: (payload) => guard(
      gen(function* () {
        if (!turn(true)) return yield* wrongStep;
        const parts = [];
        for (const token of PATTERN[step]) {
          if (token === "e") {
            parts.push(e.publicKey);
            mixHash(e.publicKey);
            continue;
          }
          if (token === "s") {
            parts.push(yield* encryptAndHash(s.publicKey));
            continue;
          }
          yield* mixDh(token);
        }
        parts.push(yield* encryptAndHash(payload));
        const message = new Uint8Array(Buffer.concat(parts));
        if (message.length > MAX_MESSAGE) return yield* tooLong;
        step++;
        return message;
      })
    ),
    /** Section 5.3 ReadMessage: the payload inside the peer's next handshake message. */
    read: (message) => guard(
      gen(function* () {
        if (!turn(false)) return yield* wrongStep;
        if (message.length > MAX_MESSAGE) return yield* tooLong;
        let offset = 0;
        for (const token of PATTERN[step]) {
          if (token === "e") {
            if (message.length - offset < DHLEN) return yield* badMessage;
            re = new Uint8Array(message.subarray(offset, offset + DHLEN));
            offset += DHLEN;
            mixHash(re);
            continue;
          }
          if (token === "s") {
            const length = DHLEN + (cipher.hasKey() ? TAGLEN : 0);
            if (message.length - offset < length) return yield* badMessage;
            rs = yield* decryptAndHash(message.subarray(offset, offset + length));
            offset += length;
            continue;
          }
          yield* mixDh(token);
        }
        const payload = yield* decryptAndHash(message.subarray(offset));
        step++;
        return payload;
      })
    ),
    /** The peer's static public key, once the message carrying it has been read and authenticated. */
    get remoteStatic() {
      return failed || rs === void 0 ? void 0 : new Uint8Array(rs);
    },
    /**
     * The handshake hash h so far: before message 1 it covers the protocol name and prologue, after each message every
     * message up to it. Once the handshake is complete it is the channel binding of section 11.2.
     */
    get hash() {
      return failed ? void 0 : new Uint8Array(h);
    },
    /** Section 5.2 Split, once: a second pair of CipherStates with the same keys would reuse nonces. */
    split: () => {
      if (failed || taken || step < PATTERN.length) return guard(wrongStep);
      taken = true;
      const [initiatorToResponder, responderToInitiator] = hkdf(ck, EMPTY);
      return succeed(
        transport(
          cipherState(initiator ? initiatorToResponder : responderToInitiator),
          cipherState(initiator ? responderToInitiator : initiatorToResponder)
        )
      );
    }
  });
};
const restoreTransport = (snapshot) => {
  const states = [snapshot.send, snapshot.receive];
  if (!states.every((state) => state.key.length === DHLEN)) return badKey;
  if (!states.every((state) => state.nonce >= 0n && state.nonce < MAX_NONCE)) return badNonce;
  return succeed(
    transport(
      cipherState(new Uint8Array(snapshot.send.key), snapshot.send.nonce),
      cipherState(new Uint8Array(snapshot.receive.key), snapshot.receive.nonce)
    )
  );
};
const transport = (send, receive) => ({
  send: { encrypt: (plaintext) => send.encryptWithAd(EMPTY, plaintext), rekey: send.rekey },
  receive: { decrypt: (ciphertext) => receive.decryptWithAd(EMPTY, ciphertext), rekey: receive.rekey },
  snapshot: () => {
    const sending = send.state();
    const receiving = receive.state();
    return sending && receiving ? succeed({ send: sending, receive: receiving }) : wrongStep;
  }
});
const cipherState = (initial, nonce2 = 0n) => {
  let k = initial;
  let n = nonce2;
  let failed = false;
  const usable = () => !failed && n < MAX_NONCE;
  const advance = (result) => {
    failed = isFailure(result);
    n++;
    return result;
  };
  return {
    hasKey: () => k !== void 0,
    encryptWithAd: (ad, plaintext) => {
      if (k === void 0) return succeed(new Uint8Array(plaintext));
      if (!usable()) return wrongStep;
      if (plaintext.length + TAGLEN > MAX_MESSAGE) return advance(tooLong);
      return advance(succeed(encrypt(k, n, ad, plaintext)));
    },
    decryptWithAd: (ad, ciphertext) => {
      if (k === void 0) return succeed(new Uint8Array(ciphertext));
      if (!usable()) return wrongStep;
      if (ciphertext.length > MAX_MESSAGE) return advance(tooLong);
      return advance(decrypt(k, n, ad, ciphertext));
    },
    /**
     * Section 5.1 Rekey() with section 4.2's default REKEY: k becomes the first 32 bytes of
     * ENCRYPT(k, maxnonce, zerolen, zeros[32]). n is kept.
     */
    rekey: () => {
      if (k !== void 0) k = encrypt(k, MAX_NONCE, EMPTY, new Uint8Array(32)).slice(0, 32);
    },
    /** A copy of k with n, or undefined once failed, spent, or without a key. */
    state: () => k === void 0 || !usable() ? void 0 : { key: new Uint8Array(k), nonce: n }
  };
};
const dh = (keyPair2, publicKey) => {
  const shared = sharedSecret(keyPair2.privateKey, publicKey);
  if (!shared) return badMessage;
  if (shared.reduce((bits, byte) => bits | byte, 0) === 0) return badMessage;
  return succeed(shared);
};
const nonce = (n) => {
  const bytes = Buffer.alloc(12);
  bytes.writeBigUInt64BE(n, 4);
  return bytes;
};
const encrypt = (k, n, ad, plaintext) => {
  const cipher = createCipheriv("aes-256-gcm", k, nonce(n), { authTagLength: TAGLEN });
  if (ad.length > 0) cipher.setAAD(ad);
  const body = plaintext.length > 0 ? cipher.update(plaintext) : EMPTY;
  return new Uint8Array(Buffer.concat([body, cipher.final(), cipher.getAuthTag()]));
};
const decrypt = (k, n, ad, ciphertext) => {
  if (ciphertext.length < TAGLEN) return badMessage;
  const decipher = createDecipheriv("aes-256-gcm", k, nonce(n), { authTagLength: TAGLEN });
  if (ad.length > 0) decipher.setAAD(ad);
  decipher.setAuthTag(ciphertext.subarray(ciphertext.length - TAGLEN));
  const plaintext = ciphertext.length > TAGLEN ? decipher.update(ciphertext.subarray(0, ciphertext.length - TAGLEN)) : EMPTY;
  try {
    return succeed(new Uint8Array(Buffer.concat([plaintext, decipher.final()])));
  } catch {
    return badMessage;
  }
};
const hkdf = (chainingKey, inputKeyMaterial) => {
  const tempKey = hmac(chainingKey, inputKeyMaterial);
  const output1 = hmac(tempKey, Uint8Array.of(1));
  return [output1, hmac(tempKey, Buffer.concat([output1, Uint8Array.of(2)]))];
};
const hmac = (key, data) => new Uint8Array(createHmac("sha256", key).update(data).digest());
const derive = (privateKey) => ({
  publicKey: derivePublicKey(privateKey),
  privateKey
});
const copyKeyPair = (pair) => ({
  publicKey: new Uint8Array(pair.publicKey),
  privateKey: new Uint8Array(pair.privateKey)
});

export { generateKeyPair, handshake, restoreTransport };
