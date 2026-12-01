import * as Config from "./config.mjs";
import { Service as Service$2 } from '../../../util/src/global.mjs';
import { Flock } from '../../../util/src/flock.mjs';
import { produce } from '../../../../node_modules/.bun/immer@11.1.4/node_modules/immer/dist/immer.mjs';
import { applyEdits, modify, parse } from '../../../../node_modules/.bun/jsonc-parser@3.3.1/node_modules/jsonc-parser/lib/esm/main.mjs';
import path__default from 'path';
import { run } from './migrate.mjs';
import { Info, SchemaURL, normalizeLegacyTabs } from './schema.mjs';
import { Service as Service$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { decodeUnknownOption, Record, Unknown, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fnUntraced, orElseSucceed, provideService, fn, catchCause, logWarning, as, failCause, fail, mapError, scoped, uninterruptibleMask, promise, addFinalizer } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { FileSystem } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FileSystem.mjs';
import { getOrUndefined, getOrElse } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

class Service extends Service$1()("@opencode/cli/config/Config") {
}
const decode = decodeUnknownOption(Info);
const decodeRecord = decodeUnknownOption(Record(String, Unknown));
const empty = {};
const layer = effect(
  Service,
  gen(function* () {
    const fs = yield* FileSystem;
    const global$1 = yield* Service$2;
    const file = path__default.join(global$1.config, "cli.json");
    const content = process.env.OPENCODE_CLI_CONFIG_CONTENT ? getOrUndefined(decode(parseRecord(process.env.OPENCODE_CLI_CONFIG_CONTENT))) : void 0;
    const readJson = fnUntraced(function* () {
      const text = yield* fs.readFileString(file).pipe(orElseSucceed(() => void 0));
      if (text === void 0) return void 0;
      return parseRecord(text);
    });
    const write = fnUntraced(function* (text) {
      const temp = file + ".tmp";
      yield* fs.makeDirectory(path__default.dirname(file), { recursive: true });
      yield* fs.writeFileString(temp, text, { mode: 384 });
      yield* fs.rename(temp, file);
    });
    const migrate = run({ file, config: global$1.config, state: global$1.state }).pipe(
      provideService(FileSystem, fs)
    );
    const withLock = (effect) => scoped(
      uninterruptibleMask(
        (restore) => gen(function* () {
          const lock = yield* restore(
            promise((signal) => Flock.acquire(file, { dir: path__default.join(global$1.state, "locks"), signal }))
          );
          yield* addFinalizer(() => promise(() => lock.release()));
          return yield* restore(effect);
        })
      )
    );
    const load = fnUntraced(function* (migration) {
      return merge(migration ?? getOrUndefined(decode(yield* readJson())), content);
    });
    const get = fn("cli.config.get")(
      () => withLock(
        gen(function* () {
          const migration = yield* migrate.pipe(
            catchCause(
              (cause) => logWarning("failed to migrate cli config", { cause }).pipe(as(void 0))
            )
          );
          if (migration?.cause)
            yield* logWarning("failed to persist migrated cli config", { cause: migration.cause });
          return yield* load(migration?.info);
        })
      )
    );
    const update = fn("cli.config.update")(
      (update2) => withLock(
        gen(function* () {
          const migration = yield* migrate;
          if (migration?.cause) return yield* failCause(migration.cause);
          const current = yield* load(migration?.info);
          const next = produce(current, update2);
          const edits = changes(current, next);
          if (!edits.length) return current;
          const text = yield* fs.readFileString(file).pipe(orElseSucceed(() => JSON.stringify({ $schema: SchemaURL }, null, 2)));
          const updated = edits.reduce(
            (text2, edit) => applyEdits(
              text2,
              modify(text2, edit.path, edit.value, { formattingOptions: { tabSize: 2, insertSpaces: true } })
            ),
            text
          );
          const errors = [];
          const config = getOrUndefined(decode(parse(updated, errors, { allowTrailingComma: true })));
          if (errors.length || config === void 0) return yield* fail(new Error("Invalid CLI config update"));
          yield* write(updated.endsWith("\n") ? updated : updated + "\n");
          return merge(config, content);
        })
      ).pipe(mapError((cause) => new Error("Failed to update CLI config", { cause })))
    );
    return Service.of({ path: file, get, update });
  })
);
function merge(...values) {
  return getOrElse(
    decode(
      values.reduce(
        (result, value) => mergeRecords(result, normalizeLegacyTabs(value) ?? {}),
        {}
      )
    ),
    () => empty
  );
}
function mergeRecords(base, overlay) {
  return Object.entries(overlay).reduce(
    (result, [key, value]) => {
      result[key] = isRecord(result[key]) && isRecord(value) ? mergeRecords(result[key], value) : value;
      return result;
    },
    { ...base }
  );
}
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function parseRecord(text) {
  const errors = [];
  const value = parse(text, errors, { allowTrailingComma: true });
  if (errors.length) return void 0;
  return getOrUndefined(decodeRecord(value));
}
function changes(before, after, path2 = []) {
  if (Object.is(before, after)) return [];
  if (before !== null && after !== null && typeof before === "object" && typeof after === "object" && !Array.isArray(before) && !Array.isArray(after)) {
    return [.../* @__PURE__ */ new Set([...Object.keys(before), ...Object.keys(after)])].flatMap((key) => {
      if (!(key in after)) return [{ path: [...path2, key], value: void 0 }];
      if (!(key in before)) return [{ path: [...path2, key], value: after[key] }];
      return changes(before[key], after[key], [...path2, key]);
    });
  }
  return [{ path: path2, value: after }];
}

export { Info, SchemaURL, Service, layer, normalizeLegacyTabs };
