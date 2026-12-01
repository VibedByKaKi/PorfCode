import * as Link from "./link.mjs";
import '../../../util/src/process.mjs';
import '../environment/files.mjs';
import { ID } from '../environment/environment.mjs';
import { read, open as open$1, rekeying, continues } from './frames.mjs';
import { Service as Service$1, verify } from './identity.mjs';
import { describeRefusal } from './driver.mjs';
import { Hello, FromWorker, ToWorker } from './wire.mjs';
import { Name, Service } from './machines.mjs';
import { restoreTransport, generateKeyPair, handshake as handshake$1 } from './noise.mjs';
import { is, Struct, BigIntFromString, Uint8ArrayFromBase64Url, TaggedError, decodeUnknownOption, Number as Number$1, Literal, fromJsonString, Unknown, encodeEffect, decodeEffect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, timeout, catchCause, fnUntraced, gen, fromResult, mapError, succeed, fail, void as void_, fromNullishOr, flatMap, catch as catch_, logWarning, logDebug, andThen, map, try as try_ } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isSuccess } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';
import { hasInterruptsOnly, hasDies } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { flatMap as flatMap$1, isNone, liftThrowable } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const text = (value) => new TextEncoder().encode(value);
const PROTOCOL = Hello.fields.protocol.literal;
const isWelcomeName = is(Name);
const isValidWelcomeName = (name) => isWelcomeName(name);
const toWelcomeName = (machine) => {
  if (isValidWelcomeName(machine)) return machine;
  const slug = machine.toLowerCase().replace(/[^a-z0-9-]/g, "-");
  const candidate = (/^[a-z]/.test(slug) ? slug : `w-${slug}`).slice(0, 63);
  return isValidWelcomeName(candidate) ? candidate : "workspace";
};
const PROLOGUE = text("opencode-link-v1");
const HOME = text("opencode-link-v1/home:");
const MACHINE = text("opencode-link-v1/machine:");
const KEY = 32;
const SIGNATURE = 64;
const TAG = 16;
const NO_SECRET = new Uint8Array(KEY);
const FIRST = KEY;
const SECOND = KEY + KEY + TAG + (KEY + SIGNATURE) + TAG;
const THIRD = KEY + TAG + (KEY + SIGNATURE + 1 + KEY) + TAG;
const DEADLINE = "10 seconds";
const REKEY_INTERVAL = 2 ** 20;
const CipherStateSnapshot = Struct({ key: Uint8ArrayFromBase64Url, nonce: BigIntFromString });
Struct({
  machine: ID,
  hello: Hello,
  transport: Struct({ send: CipherStateSnapshot, receive: CipherStateSnapshot })
});
class Closed extends TaggedError()("Link.Closed", {}) {
}
class Refused extends TaggedError()("Link.Refused", {}) {
  get message() {
    return "The link was refused.";
  }
}
const authenticateMachine = (machines) => (peer) => machines.identify(peer.key).pipe(
  catch_(() => {
    if (peer.hasSecret)
      return machines.join({ secret: peer.secret, key: peer.key }).pipe(mapError(() => new Refused()));
    return fail(new Refused());
  })
);
const refuse = (step) => (cause) => (hasInterruptsOnly(cause) ? void_ : hasDies(cause) ? logWarning(`${step} refused the link`, cause) : logDebug(`${step} refused the link`, cause)).pipe(andThen(fail(new Refused())));
fn("Link.accept")(
  function* (carrier, fixed = {}) {
    const machines = yield* Service;
    const accepted = yield* handshake(carrier, authenticateMachine(machines), fixed);
    return { machine: accepted.machine, send: accepted.ciphers.send, receive: accepted.ciphers.receive };
  },
  timeout(DEADLINE),
  catchCause(refuse("Link.accept"))
);
const parseHello = (bytes) => {
  const unreadable = { _tag: "Rejected", reason: { type: "protocol-error" } };
  const message = flatMap$1(decodeUtf8(bytes), decodeJson);
  const version = flatMap$1(message, decodeHelloProtocol);
  if (isNone(message) || isNone(version)) return unreadable;
  if (version.value.protocol !== PROTOCOL)
    return { _tag: "Rejected", reason: { type: "protocol-mismatch", worker: version.value.protocol, server: PROTOCOL } };
  const hello = decodeHello(message.value);
  if (isNone(hello)) return unreadable;
  return { _tag: "Accepted", hello: hello.value };
};
const logRefusal = (machine, reason) => logWarning(`Refused machine ${machine}: ${describeRefusal(reason)}`);
const serveWith = fnUntraced(function* (carrier, authenticate, refused, fixed, options) {
  const accepted = yield* gen(function* () {
    const accepted2 = yield* handshake(carrier, authenticate, fixed);
    return { ...accepted2, first: yield* read(carrier, accepted2.ciphers.receive) };
  }).pipe(timeout(DEADLINE), catchCause(refuse("Link.serve")));
  const parsed = parseHello(accepted.first);
  if (parsed._tag === "Rejected") {
    yield* logRefusal(accepted.machine, parsed.reason);
    yield* refused(accepted.machine, parsed.reason);
    return yield* new Refused();
  }
  return yield* open(carrier, { ...accepted, hello: parsed.hello }, options);
});
const open = fnUntraced(function* (carrier, link, options) {
  const persist = options.persist;
  const half = { sending: false, receiving: false };
  const save = () => {
    const transport = link.transport.snapshot();
    persist?.(
      isSuccess(transport) && !half.sending && !half.receiving ? { machine: link.machine, hello: link.hello, transport: transport.success } : void 0
    );
  };
  save();
  const ciphers = persist ? {
    send: {
      encrypt: (plaintext) => {
        const result = link.ciphers.send.encrypt(plaintext);
        half.sending = isSuccess(result) && continues(plaintext);
        save();
        return result;
      }
    },
    receive: {
      decrypt: (ciphertext) => {
        const result = link.ciphers.receive.decrypt(ciphertext);
        half.receiving = isSuccess(result) && continues(result.success);
        save();
        return result;
      }
    }
  } : link.ciphers;
  const frames = yield* open$1(carrier, ciphers, workerCodec);
  return {
    machine: link.machine,
    connection: { hello: link.hello, send: frames.send, messages: frames.messages, describe: carrier.describe }
  };
});
const serve = fn("Link.serve")(function* (carrier, fixed = {}, options = {}) {
  const machines = yield* Service;
  return yield* serveWith(carrier, authenticateMachine(machines), machines.refuse, fixed, options);
});
fn("Link.resume")(function* (carrier, state, fixed = {}, options = {}) {
  const transport = yield* fromResult(restoreTransport(state.transport)).pipe(
    mapError(() => new Refused())
  );
  const interval = fixed.rekeyInterval ?? REKEY_INTERVAL;
  const ciphers = rekeying(transport, interval, {
    sent: Number(state.transport.send.nonce % BigInt(interval)),
    received: Number(state.transport.receive.nonce % BigInt(interval))
  });
  return yield* open(carrier, { machine: state.machine, hello: state.hello, transport, ciphers }, options);
});
fn("Link.serveDirect")(function* (carrier, options, fixed = {}) {
  const expected = new Uint8Array(options.peerKey);
  if (expected.length !== KEY) return yield* new Refused();
  return yield* serveWith(
    carrier,
    (peer) => !peer.hasSecret && same(peer.key, expected) ? succeed(options.machine) : fail(new Refused()),
    () => void_,
    fixed,
    {}
  );
});
const handshake = fnUntraced(function* (carrier, authenticate, fixed) {
  const identity = yield* Service$1;
  const local = fixed.static ?? generateKeyPair();
  const noise = yield* fromResult(
    handshake$1({ initiator: false, prologue: PROLOGUE, static: local, ephemeral: fixed.ephemeral })
  );
  yield* fromResult(noise.read(yield* receive(carrier, FIRST)));
  const signature = yield* identity.sign(concat(HOME, local.publicKey, yield* fromNullishOr(noise.hash)));
  yield* carrier.send(yield* fromResult(noise.write(concat(yield* identity.publicKey(), signature))));
  const h2 = yield* fromNullishOr(noise.hash);
  const payload = yield* fromResult(noise.read(yield* receive(carrier, THIRD)));
  const key = payload.slice(0, KEY);
  const signed = concat(MACHINE, yield* fromNullishOr(noise.remoteStatic), h2);
  if (!verify(key, signed, payload.subarray(KEY, KEY + SIGNATURE))) return yield* new Refused();
  const flag = payload[KEY + SIGNATURE];
  const secret = payload.slice(KEY + SIGNATURE + 1);
  if (flag > 1 || flag === 0 && !same(secret, NO_SECRET)) return yield* new Refused();
  const machine = yield* authenticate({ key, hasSecret: flag === 1, secret });
  const transport = yield* fromResult(noise.split());
  const ciphers = rekeying(transport, fixed.rekeyInterval ?? REKEY_INTERVAL);
  yield* carrier.send(yield* fromResult(ciphers.send.encrypt(text(toWelcomeName(machine)))));
  return { machine, transport, ciphers };
});
const dial = fn("Link.dial")(
  function* (carrier, options) {
    const home = new Uint8Array(options.home);
    const secret = options.secret === void 0 ? NO_SECRET : new Uint8Array(options.secret);
    if (secret.length !== KEY) return yield* new Refused();
    const local = options.static ?? generateKeyPair();
    const noise = yield* fromResult(
      handshake$1({ initiator: true, prologue: PROLOGUE, static: local, ephemeral: options.ephemeral })
    );
    yield* carrier.send(yield* fromResult(noise.write(new Uint8Array(0))));
    const h1 = yield* fromNullishOr(noise.hash);
    const payload = yield* fromResult(noise.read(yield* receive(carrier, SECOND)));
    const signed = concat(HOME, yield* fromNullishOr(noise.remoteStatic), h1);
    if (!same(payload.subarray(0, KEY), home) || !verify(home, signed, payload.subarray(KEY)))
      return yield* new Refused();
    const signature = options.identity.sign(concat(MACHINE, local.publicKey, yield* fromNullishOr(noise.hash)));
    const flag = Uint8Array.of(options.secret === void 0 ? 0 : 1);
    yield* carrier.send(
      yield* fromResult(noise.write(concat(options.identity.publicKey, signature, flag, secret)))
    );
    const ciphers = rekeying(yield* fromResult(noise.split()), options.rekeyInterval ?? REKEY_INTERVAL);
    const welcome = utf8.decode(yield* fromResult(ciphers.receive.decrypt(yield* carrier.receive)));
    if (!isValidWelcomeName(welcome)) return yield* new Refused();
    return { machine: welcome, send: ciphers.send, receive: ciphers.receive };
  },
  catchCause(refuse("Link.dial"))
);
fn("Link.connect")(function* (carrier, options) {
  const dialed = yield* dial(carrier, options);
  const frames = yield* open$1(carrier, dialed, { decode: toWorker.decode, encode: fromWorker.encode });
  return { machine: dialed.machine, send: frames.send, messages: frames.messages };
});
const receive = (carrier, length) => flatMap(
  carrier.receive,
  (message) => message.length === length ? succeed(message) : fail(new Refused())
);
const utf8 = new TextDecoder("utf-8", { fatal: true });
const json = (schema) => ({
  decode: (bytes) => flatMap(
    try_(() => utf8.decode(bytes)),
    decodeEffect(schema)
  ),
  encode: (message) => map(encodeEffect(schema)(message), text)
});
const decodeHelloProtocol = decodeUnknownOption(
  Struct({ type: Literal("hello"), protocol: Number$1 })
);
const decodeHello = decodeUnknownOption(Hello);
const decodeJson = decodeUnknownOption(fromJsonString(Unknown));
const decodeUtf8 = liftThrowable((bytes) => utf8.decode(bytes));
const fromWorker = json(fromJsonString(FromWorker));
const toWorker = json(fromJsonString(ToWorker));
const workerCodec = {
  // A second hello is as bad as any other message that is not valid here.
  decode: (bytes) => flatMap(
    fromWorker.decode(bytes),
    (message) => message.type === "hello" ? fail(new Refused()) : succeed(message)
  ),
  encode: toWorker.encode
};
const concat = (...parts) => new Uint8Array(Buffer.concat(parts));
const same = (left, right) => Buffer.compare(left, right) === 0;

export { Closed, Refused, dial, logRefusal, parseHello, serve, workerCodec };
