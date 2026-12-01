import * as Identity from "./identity.mjs";
import NodeCrypto__default from 'node:crypto';
import { stat, readFile, mkdir, writeFile } from 'node:fs/promises';
import path__default from 'node:path';
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { node as node$1, Service as Service$1 } from '../../../util/src/global.mjs';
import { Service as Service$3, node as node$2 } from '../kv.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { map, gen, catchIf, mapError, tryPromise, suspend, tap, sync, succeed, fnUntraced } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Service as Service$2 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { TaggedError, String as String$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { makeUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';

const FILE = path__default.join("machine", "home-key");
const KV_KEY = "machine.home-key";
const SEED_BYTES = 32;
const KEY_BYTES = 32;
const SIGNATURE_BYTES = 64;
const PKCS8 = Buffer.from("302e020100300506032b657004220420", "hex");
const SPKI = Buffer.from("302a300506032b6570032100", "hex");
class InvalidKey extends TaggedError()("Identity.InvalidKey", {
  file: String$1,
  reason: String$1
}) {
  get message() {
    return `Cannot use the home key at ${this.file}: ${this.reason}. Every paired machine trusts this key, so it is never replaced.`;
  }
}
class Service extends Service$2()("@opencode/Identity") {
}
const invalid = (file, reason) => new InvalidKey({ file, reason });
const code = (cause) => cause instanceof Error && "code" in cause ? cause.code : void 0;
const fromSeed = (seed) => {
  if (seed.length !== SEED_BYTES) throw new RangeError(`An Ed25519 seed is ${SEED_BYTES} bytes, not ${seed.length}`);
  const privateKey = NodeCrypto__default.createPrivateKey({ key: Buffer.concat([PKCS8, seed]), format: "der", type: "pkcs8" });
  return {
    publicKey: new Uint8Array(
      NodeCrypto__default.createPublicKey(privateKey).export({ format: "der", type: "spki" }).subarray(SPKI.length)
    ),
    sign: (bytes) => new Uint8Array(NodeCrypto__default.sign(null, bytes, privateKey))
  };
};
const verify = (publicKey, bytes, signature) => {
  if (publicKey.length !== KEY_BYTES || signature.length !== SIGNATURE_BYTES) return false;
  try {
    return NodeCrypto__default.verify(
      null,
      bytes,
      NodeCrypto__default.createPublicKey({ key: Buffer.concat([SPKI, publicKey]), format: "der", type: "spki" }),
      signature
    );
  } catch {
    return false;
  }
};
const read = (file) => tryPromise({
  try: () => readFile(file),
  catch: (cause) => cause
});
const generateSeed = () => new Uint8Array(NodeCrypto__default.randomBytes(SEED_BYTES));
const create = (file) => gen(function* () {
  const seed = generateSeed();
  yield* tryPromise({
    try: async () => {
      await mkdir(path__default.dirname(file), { recursive: true, mode: 448 });
      await writeFile(file, seed, { flag: "wx", mode: 384 });
    },
    catch: (cause) => invalid(file, `could not be created: ${String(cause)}`)
  });
  return seed;
});
const load = (file) => gen(function* () {
  const seed = yield* read(file).pipe(
    catchIf(
      (cause) => code(cause) === "ENOENT",
      () => create(file)
    ),
    mapError(
      (cause) => cause instanceof InvalidKey ? cause : invalid(file, `could not be read: ${String(cause)}`)
    )
  );
  if (seed.length !== SEED_BYTES)
    return yield* invalid(file, `expected a ${SEED_BYTES}-byte key, found ${seed.length} bytes`);
  if (process.platform !== "win32") {
    const mode = (yield* tryPromise({
      try: () => stat(file),
      catch: (cause) => invalid(file, `could not be read: ${String(cause)}`)
    })).mode;
    if (mode & 63)
      return yield* invalid(
        file,
        `its mode ${(mode & 511).toString(8)} lets other users read it; run "chmod 600 ${file}"`
      );
  }
  return { ...fromSeed(seed), seed: new Uint8Array(seed) };
});
const makeService = (loadKey) => {
  const lock = makeUnsafe(1);
  let loaded;
  const current = suspend(
    () => loaded ? succeed(loaded) : lock.withPermits(1)(
      suspend(
        () => loaded ? succeed(loaded) : tap(loadKey, (key) => sync(() => loaded = key))
      )
    )
  );
  return Service.of({
    publicKey: () => map(current, (key) => key.publicKey),
    sign: (bytes) => map(current, (key) => key.sign(bytes)),
    seed: () => map(current, (key) => new Uint8Array(key.seed))
  });
};
const loadFromKv = fnUntraced(function* (kv) {
  const existing = yield* kv.get(KV_KEY);
  if (existing === void 0) {
    const seed2 = generateSeed();
    yield* kv.set(KV_KEY, Buffer.from(seed2).toString("base64url"));
    return { ...fromSeed(seed2), seed: seed2 };
  }
  if (typeof existing !== "string") return yield* invalid(KV_KEY, "stored home key is not a string");
  const seed = Buffer.from(existing, "base64url");
  if (seed.length !== SEED_BYTES || Buffer.from(seed).toString("base64url") !== existing)
    return yield* invalid(KV_KEY, `expected a ${SEED_BYTES}-byte base64url key`);
  return { ...fromSeed(seed), seed: new Uint8Array(seed) };
});
const layer = effect(
  Service,
  map(Service$1, (global) => makeService(load(path__default.join(global.state, FILE))))
);
const kvLayer = effect(
  Service,
  map(Service$3, (kv) => makeService(loadFromKv(kv)))
);
makeGlobalNode({ service: Service, layer: kvLayer, deps: [node$2] });
const node = makeGlobalNode({ service: Service, layer, deps: [node$1] });

export { InvalidKey, Service, fromSeed, kvLayer, node, verify };
