import * as ToolRuntime from "./tool-runtime.mjs";
import { ToolError, toolError } from './tool-error.mjs';
import { inputTypeScript, outputTypeScript, identifierSegment, inputProperties, stringParameter, isEmptyInput, decodeInput, decodeOutput } from './tool-schema.mjs';
import { isNamespace } from './namespace.mjs';
import { isTool } from './tool.mjs';
import { HostFailure } from '../../../../node_modules/.bun/psychoscript@0.3.0_2155bb14b3e64f80/node_modules/psychoscript/dist/runtime/model.mjs';
import { Int, isGreaterThan, isGreaterThanOrEqualTo, Struct, optionalKey, String as String$1, NullOr, Array as ArraySchema } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { sync, onExit, andThen, mapError, suspend, fail, flatMap, catchCause, interrupt, try as try_, void as void_, gen, succeed, onError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { fn, namespace, durableFn } from '../../../../node_modules/.bun/psychoscript@0.3.0_2155bb14b3e64f80/node_modules/psychoscript/dist/effect/host-function.mjs';
import { isSuccess } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { hasInterruptsOnly, squash, prettyErrors } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { format } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Formatter.mjs';

const hooked = (call, before, after, run, detaching) => {
  const observed = after === void 0 ? run : onExit(run, (exit) => {
    if (detaching?.()) return void_;
    if (isSuccess(exit)) return after(call, { status: "success", value: exit.value });
    if (hasInterruptsOnly(exit.cause)) return after(call, { status: "interrupted" });
    return after(call, { status: "failure", error: squash(exit.cause) });
  });
  return before === void 0 ? observed : andThen(before(call), observed);
};
const defaultSearchLimit = 10;
const PositiveInt = Int.check(isGreaterThan(0));
const NonNegativeInt = Int.check(isGreaterThanOrEqualTo(0));
const SearchInput = Struct({
  query: optionalKey(String$1),
  namespace: optionalKey(String$1),
  limit: optionalKey(PositiveInt),
  offset: optionalKey(NonNegativeInt)
});
const SearchItem = Struct({
  path: String$1,
  description: String$1,
  signature: String$1
});
const SearchOutput = Struct({
  items: ArraySchema(SearchItem),
  remaining: NonNegativeInt,
  next: NullOr(Struct({ offset: NonNegativeInt }))
});
const toolExpression = (path) => "tools" + path.split(".").map((segment) => identifierSegment.test(segment) ? `.${segment}` : `[${JSON.stringify(segment)}]`).join("");
const toolTrie = (tools) => {
  const root = { children: /* @__PURE__ */ new Map() };
  const insert = (node, group) => {
    for (const [name, value] of Object.entries(group)) {
      let current = node;
      for (const segment of name.split(".")) {
        if (segment === "") throw new TypeError(`Tool name '${name}' contains an empty segment.`);
        const child = current.children.get(segment) ?? { children: /* @__PURE__ */ new Map() };
        current.children.set(segment, child);
        current = child;
      }
      if (isTool(value)) current.tool = value;
      else if (isNamespace(value)) {
        current.namespace = value;
        insert(current, value.tools);
      } else insert(current, value);
    }
  };
  insert(root, tools);
  return root;
};
const canonicalSegments = (path) => path.flatMap((segment) => segment.split("."));
const flattenTools = (node, path = [], namespaces = []) => {
  const next = node.namespace === void 0 ? namespaces : [...namespaces, node.namespace];
  return [
    ...node.tool === void 0 ? [] : [{ path: path.join("."), tool: node.tool, namespaces: next }],
    ...Array.from(node.children).flatMap(([name, child]) => flattenTools(child, [...path, name], next))
  ];
};
const describeTool = (visible) => {
  let signature;
  return {
    path: visible.path,
    description: visible.tool.description,
    get signature() {
      return signature ??= [
        toolExpression(visible.path),
        stringParameter(visible.tool)?.signature ?? (isEmptyInput(visible.tool) ? "()" : `(${inputTypeScript(visible.tool, true)})`),
        `: Promise<${outputTypeScript(visible.tool, true)}>`
      ].join("");
    }
  };
};
const fieldWeights = {
  name: 3,
  namespace: 2,
  description: 1,
  namespaceDescription: 0.4,
  parameters: 0.3
};
const searchFields = Object.keys(fieldWeights);
const k1 = 1.2;
const lengthNormalization = 0.75;
const brevityBoost = 0.5;
const prefixWeight = 0.3;
const splitWords = (text) => text.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 0);
const stem = (word) => {
  if (word.length > 4 && word.endsWith("ies")) return word.slice(0, -3) + "y";
  if (word.length > 4 && /(?:ss|sh|ch|x|z|us)es$/.test(word)) return word.slice(0, -2);
  if (word.length > 2 && word.endsWith("s") && !/(?:ss|us|is)$/.test(word)) return word.slice(0, -1);
  return word;
};
const searchWords = (text) => splitWords(text).concat((text.match(/[A-Za-z0-9]*[a-z0-9][A-Z][A-Za-z0-9]*/g) ?? []).map((word) => word.toLowerCase())).map(stem);
const fieldWords = (text, cache) => {
  const cached = cache.get(text);
  if (cached) return cached;
  const words = searchWords(text);
  cache.set(text, words);
  return words;
};
const wordIndexes = /* @__PURE__ */ new WeakMap();
const shared = typeof WeakRef === "undefined" || typeof FinalizationRegistry === "undefined" ? void 0 : {
  indexes: /* @__PURE__ */ new Map(),
  cleanup: new FinalizationRegistry(({ key, ref }) => {
    if (shared?.indexes.get(key) === ref) shared.indexes.delete(key);
  })
};
const wordIndexFor = (index) => {
  const cached = wordIndexes.get(index);
  if (cached) return cached;
  const texts = index.map((entry) => entry.text());
  const key = shared ? textKey(texts) : void 0;
  const reused = key === void 0 ? void 0 : shared?.indexes.get(key)?.deref();
  if (reused) {
    wordIndexes.set(index, reused);
    return reused;
  }
  const built = buildWordIndex(texts);
  wordIndexes.set(index, built);
  if (shared && key !== void 0) {
    const ref = new WeakRef(built);
    shared.indexes.set(key, ref);
    shared.cleanup.register(built, { key, ref });
  }
  return built;
};
const textKey = (texts) => {
  let first = 2166136261;
  let second = 2654435769;
  const add = (text) => {
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      first = Math.imul(first ^ code, 16777619);
      second = Math.imul(second ^ code, 1540483477);
      second ^= second >>> 15;
    }
    first = Math.imul(first ^ 31, 16777619);
    second = Math.imul(second ^ 31, 1540483477);
  };
  for (const text of texts)
    for (const field of searchFields) {
      for (const part of text[field]) add(part);
      add("\0");
    }
  return `${texts.length}:${(first >>> 0).toString(36)}:${(second >>> 0).toString(36)}`;
};
const buildWordIndex = (texts) => {
  const cache = /* @__PURE__ */ new Map();
  const words = (texts2) => texts2.flatMap((text) => fieldWords(text, cache));
  const fields = texts.map((text) => {
    return {
      namespace: words(text.namespace),
      name: words(text.name),
      description: words(text.description),
      parameters: words(text.parameters),
      namespaceDescription: words(text.namespaceDescription)
    };
  });
  const averageLength = Object.fromEntries(
    searchFields.map((field) => [
      field,
      fields.reduce((sum, entry) => sum + entry[field].length, 0) / texts.length || 1
    ])
  );
  const building = /* @__PURE__ */ new Map();
  const weights = /* @__PURE__ */ new Map();
  fields.forEach((entry, position) => {
    weights.clear();
    for (const field of searchFields) {
      const weight = fieldWeights[field] / (1 - lengthNormalization + lengthNormalization * entry[field].length / averageLength[field]);
      for (const word of entry[field]) weights.set(word, (weights.get(word) ?? 0) + weight);
    }
    for (const [word, weight] of weights) {
      let posting = building.get(word);
      if (!posting) building.set(word, posting = { positions: [], weights: [] });
      posting.positions.push(position);
      posting.weights.push(weight);
    }
  });
  const postings = new Map(
    [...building].map(([word, posting]) => [
      word,
      { positions: Int32Array.from(posting.positions), weights: Float32Array.from(posting.weights) }
    ])
  );
  return { postings, documents: texts.length, words: [...postings.keys()].sort() };
};
const prefixMatches = (words, term) => {
  if (term.length < 4) return [];
  let low = 0;
  let high = words.words.length;
  while (low < high) {
    const middle = low + high >> 1;
    if (words.words[middle] < term) low = middle + 1;
    else high = middle;
  }
  const matches = [];
  for (let i = low; i < words.words.length && words.words[i].startsWith(term); i++)
    if (words.words[i] !== term) matches.push([words.words[i], prefixWeight]);
  return matches;
};
const rank = (entries, query, index) => {
  const terms = searchWords(query);
  if (terms.length === 0)
    return [...entries].sort((left, right) => compareText(left.description.path, right.description.path));
  const words = wordIndexFor(index);
  const allowed = entries === index ? void 0 : new Set(entries.map((entry) => entry.position));
  const scores = /* @__PURE__ */ new Map();
  for (const term of terms) {
    const best = /* @__PURE__ */ new Map();
    for (const [word, factor] of [[term, 1], ...prefixMatches(words, term)]) {
      const posting = words.postings.get(word);
      if (!posting) continue;
      const idf = Math.log(1 + (words.documents - posting.positions.length + 0.5) / (posting.positions.length + 0.5));
      for (let i = 0; i < posting.positions.length; i++) {
        const position = posting.positions[i];
        if (allowed && !allowed.has(position)) continue;
        const weight = posting.weights[i];
        const score = factor * idf * weight * (k1 + 1) / (weight + k1);
        if (score > (best.get(position) ?? 0)) best.set(position, score);
      }
    }
    for (const [position, score] of best) scores.set(position, (scores.get(position) ?? 0) + score);
  }
  return [...scores].map(([position, score]) => ({
    entry: index[position],
    score: score * (1 + brevityBoost / Math.max(1, index[position].nameLength))
  })).sort(
    (left, right) => right.score - left.score || compareText(left.entry.description.path, right.entry.description.path)
  ).map(({ entry }) => entry);
};
const exactEntries = /* @__PURE__ */ new WeakMap();
const exactLookup = (searchIndex) => {
  const known = exactEntries.get(searchIndex);
  if (known !== void 0) return known;
  const made = {
    paths: new Map(searchIndex.map((entry) => [entry.description.path, entry])),
    expressions: new Map(searchIndex.map((entry) => [toolExpression(entry.description.path), entry]))
  };
  exactEntries.set(searchIndex, made);
  return made;
};
const makeSearchTool = (searchIndex) => ({
  _tag: "CodeModeTool",
  description: "Search available tools",
  input: SearchInput,
  output: SearchOutput,
  execute: (input) => sync(() => {
    const request = input;
    const query = request.query ?? "";
    const offset = request.offset ?? 0;
    let ns = request.namespace;
    if (ns !== void 0 && !searchIndex.some((entry) => entry.description.path.startsWith("tools."))) {
      if (ns === "tools") ns = void 0;
      else if (ns.startsWith("tools.")) ns = ns.slice("tools.".length);
    }
    const inScope = (entry) => ns === void 0 || entry.description.path === ns || entry.description.path.startsWith(`${ns}.`);
    const scoped = ns === void 0 ? searchIndex : searchIndex.filter(inScope);
    const trimmed = query.trim();
    const pathQuery = trimmed.startsWith("tools.") ? trimmed.slice("tools.".length) : trimmed;
    const lookup2 = exactLookup(searchIndex);
    const exact = pathQuery === "" ? void 0 : [lookup2.paths.get(pathQuery), lookup2.expressions.get(trimmed)].filter((entry) => entry !== void 0 && inScope(entry)).toSorted((left, right) => left.position - right.position)[0];
    if (exact !== void 0) {
      return {
        items: [{ ...exact.description, path: toolExpression(exact.description.path) }],
        remaining: 0,
        next: null
      };
    }
    const ranked = rank(scoped, pathQuery, searchIndex);
    const items = ranked.slice(offset, offset + (request.limit ?? defaultSearchLimit)).map(({ description }) => ({
      ...description,
      path: toolExpression(description.path)
    }));
    const remaining = Math.max(0, ranked.length - offset - items.length);
    return {
      items,
      remaining,
      next: remaining > 0 ? { offset: offset + items.length } : null
    };
  })
});
const searchSignature = (() => {
  const tool = makeSearchTool([]);
  return `search(query: string | ${inputTypeScript(tool, true)}): ${outputTypeScript(tool, true)}`;
})();
const toSearchEntry = (visible, position) => {
  const segments = visible.path.split(".");
  const name = segments.at(-1) ?? "";
  return {
    description: describeTool(visible),
    position,
    text: () => ({
      namespace: segments.slice(0, -1),
      name: [name],
      description: [visible.tool.description],
      // Parameter names only: their descriptions are half of all words and didn't improve ranking.
      parameters: inputProperties(visible.tool).map((property) => property.name),
      namespaceDescription: visible.namespaces.map((namespace) => namespace.description ?? "")
    }),
    nameLength: splitWords(name).length
  };
};
const prepare = (tools) => {
  const root = toolTrie(tools);
  let searchIndex;
  let catalog;
  return {
    root,
    get catalog() {
      return catalog ??= this.searchIndex.map((entry) => entry.description);
    },
    get searchIndex() {
      return searchIndex ??= flattenTools(root).sort((left, right) => compareText(left.path, right.path)).map(toSearchEntry);
    }
  };
};
const lookup = (root, segments) => segments.reduce((node, segment) => node?.children.get(segment), root);
const namespaceKeys = (root, path) => {
  const segments = canonicalSegments(path);
  const node = lookup(root, segments);
  if (node === void 0) {
    throw toolRuntimeError("UnknownTool", `Unknown tool namespace '${segments.join(".")}'.`);
  }
  return Array.from(node.children.keys());
};
const resolve = (root, path, index) => {
  const segments = canonicalSegments(path);
  const node = lookup(root, segments);
  if (node === void 0) {
    const name = segments.join(".");
    const ns = segments.length > 1 && root.children.has(segments[0]) ? segments[0] : void 0;
    const closest = rank(
      ns ? index.filter((entry) => entry.description.path.startsWith(`${ns}.`)) : index,
      ns ? segments.slice(1).join(" ") : name,
      index
    )[0];
    return toolRuntimeError(
      "UnknownTool",
      closest ? `Unknown tool '${name}'. Did you mean ${toolExpression(closest.description.path)}?` : `Unknown tool '${name}'.`,
      ["Use search to find available tools."]
    );
  }
  if (node.tool === void 0) {
    const name = segments.join(".");
    const under = index.filter((entry) => entry.description.path.startsWith(`${name}.`));
    const ranked = rank(under, segments.at(-1) ?? "", index);
    const shown = [...ranked, ...under.filter((entry) => !ranked.includes(entry))].slice(0, 3).map((entry) => toolExpression(entry.description.path));
    const more = under.length - shown.length;
    return toolRuntimeError(
      "UnknownTool",
      shown.length === 0 ? `Tool '${name}' is not callable.` : `Tool '${name}' is not callable, it is a namespace. Did you mean ${new Intl.ListFormat("en", { type: "disjunction" }).format(shown)}?`,
      [
        more > 0 ? `${more} more under '${name}'. Use search({ namespace: ${JSON.stringify(name)} }) to list them.` : "Use search to find available tools."
      ]
    );
  }
  return node.tool;
};
const toolRuntimeError = (kind, message, suggestions = []) => new HostFailure(kind, message, suggestions);
const diagnosed = (effect) => mapError(
  effect,
  (error) => error instanceof ToolError ? new HostFailure("ToolFailure", error.message) : error
);
const toolCalls = (metadata) => metadata === null ? [] : metadata.calls.map((call) => ({ name: call.name }));
const globals = (prepared, hooks, run, maxToolCalls) => {
  const state = run.metadata ??= { maxToolCalls: maxToolCalls ?? null, calls: [] };
  const invocations = /* @__PURE__ */ new Map();
  const root = prepared.root;
  const admit = (name, key, again) => {
    if (again && state.calls.some((call) => call.key === key)) return;
    if (state.maxToolCalls !== null && state.calls.length >= state.maxToolCalls) {
      throw toolRuntimeError(
        "ToolCallLimitExceeded",
        `Execution exceeded its tool-call limit of ${state.maxToolCalls}.`
      );
    }
    state.calls.push({ name, key });
  };
  const decode = (name, tool, args) => {
    const json = args.map(toJson);
    const normalized = json.length === 0 ? [{}] : json;
    if (normalized.length !== 1)
      throw toolRuntimeError("InvalidToolInput", `Tool '${name}' expects at most one input object.`);
    const input = normalized[0];
    const field = typeof input === "string" ? stringParameter(tool)?.name : void 0;
    try {
      return decodeInput(tool, field === void 0 ? input : { [field]: input });
    } catch (cause) {
      throw toolRuntimeError(
        "InvalidToolInput",
        `Invalid input for tool '${name}': ${String(cause)}`,
        name === "search" ? ['Pass search a query string or an object, such as search("issues") or search({ namespace: "github" }).'] : ["The signature may have changed. Use search to get the current signature."]
      );
    }
  };
  const failure = (effect) => effect.pipe(
    catchCause((cause) => {
      if (hasInterruptsOnly(cause)) return interrupt;
      return fail(
        toolError(
          prettyErrors(cause).map((error) => error.cause ? format(error) : error.message || error.name).join("\n")
        )
      );
    })
  );
  const output = (name, tool, raw) => try_({
    try: () => {
      const text = JSON.stringify(decodeOutput(tool, raw));
      return text === void 0 ? void 0 : JSON.parse(text);
    },
    catch: (cause) => toolRuntimeError("InvalidToolOutput", `Invalid output from tool '${name}': ${cause}`)
  });
  const executeTool = (name, tool, run2, args, call, again) => diagnosed(
    suspend(() => {
      const key = call.key;
      let input;
      try {
        input = decode(name, tool, args);
        admit(name, key, again);
      } catch (error) {
        return fail(error);
      }
      return hooked(
        { name, input, key },
        hooks["tool.before"],
        hooks["tool.after"],
        flatMap(failure(suspend(() => run2(input, { key }))), (raw) => output(name, tool, raw)),
        call.suspending
      );
    })
  );
  const durableFn$1 = (name, tool, durable) => durableFn({
    start: (args, call) => diagnosed(
      gen(function* () {
        const key = call.key;
        const input = yield* try_({ try: () => decode(name, tool, args), catch: (error) => error });
        yield* try_({ try: () => admit(name, key, false), catch: (error) => error });
        const invocation = { name, input, key };
        invocations.set(key, invocation);
        const before = hooks["tool.before"];
        const after = hooks["tool.after"];
        const started = failure(suspend(() => durable.start(input, { key }))).pipe(
          flatMap(
            (raw) => try_({
              try: () => {
                const text = JSON.stringify(raw);
                return text === void 0 ? null : JSON.parse(text);
              },
              catch: (cause) => toolRuntimeError("InvalidToolOutput", `Invalid start data from tool '${name}': ${cause}`)
            })
          )
        );
        const observed = after === void 0 ? started : onError(started, (cause) => {
          invocations.delete(key);
          if (hasInterruptsOnly(cause)) return after(invocation, { status: "interrupted" });
          return after(invocation, { status: "failure", error: squash(cause) });
        });
        return yield* before === void 0 ? observed : andThen(before(invocation), observed);
      })
    ),
    wait: (data, call) => {
      const key = call.key;
      const wait = durable.wait;
      const after = hooks["tool.after"];
      const waited = gen(function* () {
        const raw = yield* failure(suspend(() => wait(data, { key })));
        return yield* output(name, tool, raw);
      });
      if (after === void 0) return diagnosed(waited);
      const known = invocations.get(key);
      const invocation = known !== void 0 ? succeed(known) : try_({
        try: () => ({ name, input: decode(name, tool, call.args), key }),
        catch: (error) => error
      });
      return diagnosed(
        flatMap(
          invocation,
          (invocation2) => onExit(waited, (exit) => {
            if (call.suspending()) return void_;
            invocations.delete(key);
            if (isSuccess(exit)) return after(invocation2, { status: "success", value: exit.value });
            if (hasInterruptsOnly(exit.cause)) return after(invocation2, { status: "interrupted" });
            return after(invocation2, { status: "failure", error: squash(exit.cause) });
          })
        )
      );
    },
    cancel: (data) => diagnosed(failure(durable.cancel(data)))
  });
  const functions = /* @__PURE__ */ new Map();
  const toolFunction = (name, tool) => {
    const known = functions.get(tool);
    if (known !== void 0) return known;
    const execute = tool.execute;
    const made = "_tag" in execute && execute._tag === "CodeModeDurable" ? durableFn$1(name, tool, execute) : fn(
      (args, call) => executeTool(
        name,
        tool,
        "_tag" in execute ? execute.execute : execute,
        args,
        call,
        "_tag" in execute && execute._tag === "CodeModeIdempotent"
      ),
      { type: "async", idempotent: "_tag" in execute && execute._tag === "CodeModeIdempotent" }
    );
    functions.set(tool, made);
    return made;
  };
  let searchTool;
  const searchCall = (args, call) => {
    const tool = searchTool ??= makeSearchTool(prepared.searchIndex);
    return executeTool(
      "search",
      tool,
      tool.execute,
      typeof args[0] === "string" ? [{ query: args[0] }, ...args.slice(1)] : args,
      call,
      false
    );
  };
  const search = fn(searchCall, { type: "sync-thenable" });
  const searchAlias = fn(searchCall, { type: "async" });
  return {
    tools: namespace({
      keys: (path) => namespaceKeys(root, path),
      resolve: (path) => {
        const segments = canonicalSegments(path);
        if (segments.length === 1 && segments[0] === "search" && lookup(root, segments) === void 0) {
          return searchAlias;
        }
        const found = resolve(root, path, prepared.searchIndex);
        return found instanceof HostFailure ? fn(() => fail(found), { type: "async" }) : toolFunction(segments.join("."), found);
      }
    }),
    search
  };
};
const toJson = (value) => {
  if (value === void 0 || typeof value === "function") return void 0;
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "object") return void 0;
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.toISOString() : null;
  if (value instanceof URL) return value.href;
  if (value instanceof URLSearchParams) return value.toString();
  if (value instanceof Headers) return Object.fromEntries(value);
  if (value instanceof Uint8Array) {
    throw new HostFailure(
      "InvalidDataValue",
      "A Uint8Array cannot cross to a tool; pass text instead, e.g. `new TextDecoder().decode(bytes)` or `bytes.toBase64()`."
    );
  }
  const items = Array.isArray(value) ? value : value instanceof Set ? [...value] : void 0;
  if (items !== void 0) return Array.from(items, (item) => toJson(item) ?? null);
  const out = {};
  const fields = value instanceof Error ? [["name", value.name], ["message", value.message], ...Object.entries(value)] : value instanceof Map || value instanceof RegExp ? [] : Object.entries(value);
  for (const [key, item] of fields) {
    if (key === "__proto__") continue;
    const json = toJson(item);
    if (json !== void 0) out[key] = json;
  }
  return out;
};
const compareText = (left, right) => left < right ? -1 : left > right ? 1 : 0;

export { globals, hooked, prepare, searchSignature, toolCalls, toolExpression };
