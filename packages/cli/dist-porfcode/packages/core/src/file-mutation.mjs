import * as FileMutation from "./file-mutation.mjs";
import { isUtf8 } from 'node:buffer';
import { makeLocationNode, makeGlobalNode } from '../../util/src/effect/app-node.mjs';
import { make, makeUnsafe } from './effect/keyed-mutex.mjs';
import { FSUtil } from '../../util/src/fs-util.mjs';
import { split, has, join, syncBytes, decodeBytes } from '../../util/src/bom.mjs';
import '../../util/src/process.mjs';
import './environment/files.mjs';
import './environment/environment.mjs';
import { node as node$1, Service as Service$1, key } from './file-access.mjs';
import { AbsolutePath } from '../../schema/src/schema.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, map, catchTag, undefined as undefined_, forEach, succeed, uninterruptible, as } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Service as Service$2 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { TaggedError, String } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class Service extends Service$2()("@opencode/FileMutation") {
}
class InvalidUtf8Error extends TaggedError()("FileMutation.InvalidUtf8Error", {
  path: String
}) {
  get message() {
    return "file is not valid UTF-8. It was left unchanged because rewriting it as text would replace every byte that is not UTF-8 with U+FFFD; change it with a tool that preserves its bytes, or convert it to UTF-8 first";
  }
}
const readText = fn("FileMutation.readText")(function* (files, target) {
  return decodeBytes((yield* files.read(target)).bytes);
});
const readEditableText = fn("FileMutation.readEditableText")(function* (files, target) {
  const bytes = (yield* files.read(target)).bytes;
  if (!isUtf8(bytes)) return yield* new InvalidUtf8Error({ path: target });
  return decodeBytes(bytes);
});
const readOptionalText = fn("FileMutation.readOptionalText")(function* (files, target) {
  const result = yield* files.read(target).pipe(catchTag("Environment.NotFound", () => undefined_));
  return result ? decodeBytes(result.bytes) : void 0;
});
const syncTextBom = fn("FileMutation.syncTextBom")(function* (files, target, bom) {
  const synced = syncBytes((yield* files.read(target)).bytes, bom);
  if (synced.bytes) yield* files.write(target, synced.bytes);
  return synced.text;
});
class TransactionLocks extends Service$2()(
  "@opencode/FileMutation.TransactionLocks"
) {
}
const transactionLocksNode = makeGlobalNode({
  service: TransactionLocks,
  layer: effect(TransactionLocks, make()),
  deps: []
});
const layer = effect(
  Service,
  gen(function* () {
    const access = yield* Service$1;
    const transactionLocks = yield* TransactionLocks;
    const locks = makeUnsafe();
    const withLock = (targets) => (effect) => gen(function* () {
      const places = yield* forEach(
        targets,
        (target) => typeof target === "string" ? access.locate(target) : succeed(target)
      );
      return yield* [
        ...new Set(
          places.map(
            (target) => key({
              absolute: AbsolutePath.make(FSUtil.resolve(target.absolute)),
              environment: target.environment
            })
          )
        )
      ].sort().reduceRight((result, file) => transactionLocks.withLock(file)(result), effect);
    });
    const withTargetLock = (target) => (effect) => locks.withLock(key(target))(uninterruptible(effect));
    const writeResult = (target, existed) => ({
      operation: "write",
      target: target.absolute,
      resource: target.resource,
      existed
    });
    const put = (input, store) => withTargetLock(input.target)(
      gen(function* () {
        const existed = yield* input.target.environment.files.stat(input.target.absolute).pipe(
          as(true),
          catchTag("Environment.NotFound", () => succeed(false))
        );
        yield* input.target.environment.files[store](
          input.target.absolute,
          typeof input.content === "string" ? new TextEncoder().encode(input.content) : input.content
        );
        return writeResult(input.target, existed);
      })
    );
    const write = fn("FileMutation.write")((input) => put(input, "write"));
    const append = fn("FileMutation.append")((input) => put(input, "append"));
    const writeTextPreservingBom = fn("FileMutation.writeTextPreservingBom")(
      (input) => withTargetLock(input.target)(
        gen(function* () {
          const next = split(input.content);
          const current = yield* input.target.environment.files.read(input.target.absolute, { offset: 0, length: 3 }).pipe(
            map((result) => result.bytes),
            catchTag("Environment.NotFound", () => undefined_)
          );
          const bom = Boolean(current && has(current)) || next.bom;
          yield* input.target.environment.files.write(
            input.target.absolute,
            new TextEncoder().encode(join(next.text, bom))
          );
          return { ...writeResult(input.target, current !== void 0), bom };
        })
      )
    );
    return Service.of({ withLock, write, append, writeTextPreservingBom });
  })
);
const node = makeLocationNode({ service: Service, layer, deps: [node$1, transactionLocksNode] });

export { InvalidUtf8Error, Service, node, readEditableText, readOptionalText, readText, syncTextBom };
