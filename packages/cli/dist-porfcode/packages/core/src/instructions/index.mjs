import * as Instructions from "./index.mjs";
import { createHash } from 'crypto';
import { Key as Key$1, Hash as Hash$1, removed as removed$1 } from '../../../schema/src/instruction.mjs';
import { canonicalJson } from '../util/canonical-json.mjs';
import { decodeUnknownOption, encodeSync, TaggedError, Array as ArraySchema } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { map, forEach, fail, succeed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { taggedEnum } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Data.mjs';
import { getOrUndefined, isNone } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const Key = Key$1;
const Hash = Hash$1;
const NonValue = taggedEnum();
const unavailable = NonValue.Unavailable();
const removed = NonValue.Removed();
class InitializationBlocked extends TaggedError()(
  "Instructions.InitializationBlocked",
  { keys: ArraySchema(Key) }
) {
  get message() {
    return `Instruction initialization blocked by unavailable sources: ${this.keys.join(", ")}`;
  }
}
class DuplicateKeyError extends TaggedError()("Instructions.DuplicateKeyError", {
  key: Key
}) {
  get message() {
    return `Duplicate instruction key: ${this.key}`;
  }
}
function make(source) {
  const decode = decodeUnknownOption(source.codec);
  const encode = encodeSync(source.codec);
  const initial = (value) => requireText(source.key, "initial", source.render.initial(value));
  const decodeValue = (value) => getOrUndefined(decode(value));
  return [
    {
      key: source.key,
      read: source.read.pipe(
        map((value) => {
          if (isUnavailable(value)) return unavailable;
          if (isRemoved(value)) return removed;
          return encode(value);
        })
      ),
      initial: (value) => {
        const decoded = decodeValue(value);
        return decoded === void 0 ? void 0 : initial(decoded);
      },
      changed: (previous, current) => {
        const before = decodeValue(previous);
        const after = decodeValue(current);
        if (after === void 0) return void 0;
        if (before === void 0) return initial(after);
        const text = source.render.changed(before, after);
        return text === void 0 ? void 0 : requireText(source.key, "changed", text);
      },
      removed: (previous) => {
        const decoded = decodeValue(previous);
        return decoded === void 0 || source.render.removed === void 0 ? void 0 : requireText(source.key, "removed", source.render.removed(decoded));
      }
    }
  ];
}
function combine(values) {
  const sources = values.flat();
  const keys = /* @__PURE__ */ new Set();
  for (const source of sources) {
    if (keys.has(source.key)) throw new DuplicateKeyError({ key: source.key });
    keys.add(source.key);
  }
  return sources;
}
function read(value) {
  return forEach(
    value,
    (source) => source.read.pipe(map((observed) => ({ key: source.key, value: observed }))),
    { concurrency: "unbounded" }
  );
}
function diff(observed, previous) {
  const blocked = previous ? [] : observed.flatMap((entry) => isUnavailable(entry.value) ? [entry.key] : []);
  if (blocked.length > 0) return fail(new InitializationBlocked({ keys: blocked }));
  const delta = {};
  const blobs = {};
  for (const entry of observed) {
    if (isUnavailable(entry.value)) continue;
    if (isRemoved(entry.value)) {
      if (previous && Object.hasOwn(previous, entry.key)) delta[entry.key] = removed$1;
      continue;
    }
    const next = hash(entry.value);
    if (previous?.[entry.key] === next) continue;
    delta[entry.key] = next;
    blobs[next] = entry.value;
  }
  return succeed({ delta, blobs });
}
function renderInitial(value, values) {
  return value.flatMap((source) => {
    if (!Object.hasOwn(values, source.key)) return [];
    const text = source.initial(values[source.key]);
    return text === void 0 ? [] : [{ key: source.key, text }];
  });
}
function join(rendered) {
  return render(rendered.map((part) => part.text));
}
function renderUpdate(value, previous, delta) {
  return render(
    value.flatMap((source) => {
      if (!Object.hasOwn(delta, source.key)) return [];
      const current = delta[source.key];
      if (isNone(current)) {
        if (!Object.hasOwn(previous, source.key)) return [];
        const text2 = source.removed(previous[source.key]);
        return text2 === void 0 ? [] : [text2];
      }
      const next = current.value;
      const text = Object.hasOwn(previous, source.key) ? source.changed(previous[source.key], next) : source.initial(next);
      return text === void 0 ? [] : [text];
    })
  );
}
function hash(value) {
  return Hash.make(createHash("sha256").update(canonicalJson(value)).digest("hex"));
}
function applyHashDelta(values, delta) {
  const result = { ...values };
  for (const [key, value] of Object.entries(delta)) {
    if (value === removed$1) delete result[key];
    else result[key] = value;
  }
  return result;
}
function diffByKey(previous, current, key, changed) {
  const currentKeys = new Set(current.map(key));
  const previousByKey = new Map(previous.map((value) => [key(value), value]));
  return {
    added: current.filter((value) => !previousByKey.has(key(value))),
    removed: previous.filter((value) => !currentKeys.has(key(value))),
    changed: current.flatMap((value) => {
      const before = previousByKey.get(key(value));
      return before === void 0 || !changed(before, value) ? [] : [{ previous: before, current: value }];
    })
  };
}
function listUpdate(input) {
  return (previous, current) => {
    const diff2 = diffByKey(previous, current, input.key, input.changed);
    if (diff2.added.length === 0 && diff2.changed.length === 0 && diff2.removed.length === 0)
      return [input.text.replaced, input.render(current)].join("\n");
    return [
      ...diff2.added.length === 0 ? [] : [input.text.added, ...input.entries(diff2.added)],
      ...diff2.changed.length === 0 ? [] : [input.text.changed, ...input.entries(diff2.changed.map((change) => change.current))],
      ...diff2.removed.length === 0 ? [] : [input.text.removed(diff2.removed.map(input.key).join(", "))]
    ].join("\n");
  };
}
function render(parts) {
  return parts.join("\n\n");
}
function isUnavailable(value) {
  return value === unavailable;
}
function isRemoved(value) {
  return value === removed;
}
function requireText(key, kind, text) {
  if (text.length === 0) throw new Error(`Instruction source ${key} rendered an empty ${kind}`);
  return text;
}

export { DuplicateKeyError, Hash, InitializationBlocked, Key, applyHashDelta, combine, diff, diffByKey, hash, join, listUpdate, make, read, removed, renderInitial, renderUpdate, unavailable };
