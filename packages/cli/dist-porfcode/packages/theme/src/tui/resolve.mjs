import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { expandTheme, mergeTheme } from './expand.mjs';
import { ThemeDocument, HueStep, ActionVariant, ActionState, ThemeDefinition } from './schema.mjs';
import { selectThemeMode, themeModes } from './select.mjs';
import { RGBA2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';
import { decodeUnknownSync, isSchemaError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

decodeUnknownSync(ThemeDefinition, { reportInput: true });
const decodeThemeDocumentSchema = decodeUnknownSync(ThemeDocument, { reportInput: true });
function themeDecodeError(error, name) {
  const message = isSchemaError(error) ? error.message : String(error);
  const value = /got ("[^"]*"|\S+)/.exec(message)?.[1] ?? "value";
  return new Error(`Invalid theme: ${name} ${value} is an invalid value`, { cause: error });
}
function parseThemeDocument(input, name = "theme") {
  try {
    const document = decodeThemeDocumentSchema(input);
    themeModes(document).forEach((mode) => resolveThemeDocument(document, mode));
    return document;
  } catch (error) {
    throw themeDecodeError(error, name);
  }
}
function resolveThemeDocument(document, mode) {
  const selected = selectThemeMode(document, mode);
  const definition = expandTheme(selected.theme);
  return resolveExpandedTheme(definition);
}
function resolveExpandedTheme(definition) {
  const hue = resolveHue(definition.hue);
  const categorical = definition.categorical.map((name) => {
    const scale = hue[name];
    if (!scale) throw new Error(`Categorical hue "${name}" was not found`);
    return scale;
  });
  const hueSteps = compileHueSteps(hue);
  const base = tokens(definition);
  const views = {};
  const view = (tokens2) => ({
    ...resolveView(tokens2, hue, categorical, hueSteps),
    surface: (name) => views[name]
  });
  const dialog = definition["@dialog"];
  const dialogTokens = dialog ? contextualize(base, tokens(dialog)) : base;
  views.dialog = view(dialogTokens);
  const footer = dialog?.["@footer"];
  views["dialog.footer"] = footer ? view(contextualize(dialogTokens, footer)) : views.dialog;
  return view(base);
}
function tokens(definition) {
  return {
    text: definition.text,
    background: definition.background,
    border: definition.border,
    scrollbar: definition.scrollbar,
    diff: definition.diff,
    // Optional: an unset key must stay absent, since the resolver rejects undefined values.
    ...definition.find ? { find: definition.find } : {},
    syntax: definition.syntax,
    markdown: definition.markdown
  };
}
function contextualize(base, override) {
  const result = mergeTheme(base, override);
  const text = result["text"];
  const background = result["background"];
  return {
    ...result,
    text: { ...text, action: contextualActions(base.text?.action, override.text?.action) },
    background: { ...background, action: contextualActions(base.background?.action, override.background?.action) }
  };
}
function contextualActions(base, surface) {
  return Object.fromEntries(
    ActionVariant.literals.map((variant) => {
      const baseVariant = base?.[variant];
      const surfaceVariant = surface?.[variant];
      return [
        variant,
        Object.fromEntries(
          ["base", ...ActionState.literals].map((state) => {
            const key = state === "base" ? void 0 : `$${state}`;
            return [
              key ?? "base",
              (key ? surfaceVariant?.[key] : void 0) ?? surfaceVariant?.base ?? (key ? baseVariant?.[key] : void 0) ?? baseVariant?.base
            ];
          })
        )
      ];
    })
  );
}
function resolveView(definition, hue, categorical, hueSteps) {
  const source = { hue, ...definition };
  const resolved = createResolver(source)(source, "theme");
  const find = resolved.find;
  return {
    ...resolved,
    hue,
    categorical,
    text: {
      ...resolved.text,
      action: statefulActions(resolved.text.action),
      formfield: statefulColor(resolved.text.formfield)
    },
    background: {
      ...resolved.background,
      action: statefulActions(resolved.background.action),
      formfield: statefulColor(resolved.background.formfield)
    },
    // Other matches sit on the highest raised surface; the current match looks like a focused action.
    find: {
      text: { current: find?.text?.current ?? resolved.text.action.primary.focused },
      background: {
        match: find?.background?.match ?? resolved.background.raised.max,
        current: find?.background?.current ?? resolved.background.action.primary.focused
      }
    },
    ...hueSteps
  };
}
function statefulActions(actions) {
  return Object.fromEntries(ActionVariant.literals.map((variant) => [variant, statefulColor(actions[variant])]));
}
function statefulColor(color) {
  return {
    ...color,
    state: (states) => color[ActionState.literals.find((state) => states[state]) ?? "base"]
  };
}
function compileHueSteps(hue) {
  const index = /* @__PURE__ */ new WeakMap();
  for (const [name, scale] of Object.entries(hue)) {
    HueStep.literals.forEach((step, position) => index.set(scale[step], { hue: name, step, position }));
  }
  const shift = (color, amount) => {
    const match = index.get(color);
    if (!match) return color;
    const offset = Number.isFinite(amount) ? Math.trunc(amount) : 0;
    const position = Math.max(0, Math.min(HueStep.literals.length - 1, match.position + offset));
    return hue[match.hue][HueStep.literals[position]];
  };
  return {
    source: (color) => {
      const match = index.get(color);
      return match ? { hue: match.hue, step: match.step } : void 0;
    },
    increase: (color, amount = 1) => shift(color, amount),
    decrease: (color, amount = 1) => shift(color, -amount)
  };
}
function resolveHue(definition) {
  const source = definition;
  const cache = /* @__PURE__ */ new Map();
  function resolve(name, stack) {
    const hit = cache.get(name);
    if (hit) return hit;
    if (stack.includes(name)) throw new Error(`Circular hue reference: ${[...stack, name].join(" -> ")}`);
    const value = source[name];
    if (typeof value === "string") {
      const match = /^\$hue\.(.+)$/.exec(value);
      if (!match?.[1]) throw new Error(`Hue alias "${value}" must reference a hue scale`);
      if (source[match[1]] === void 0) throw new Error(`Hue alias "${value}" references a missing hue`);
      const target = resolve(match[1], [...stack, name]);
      const result2 = Object.fromEntries(HueStep.literals.map((step) => [step, RGBA2.clone(target[step])]));
      cache.set(name, result2);
      return result2;
    }
    if (!isRecord(value)) throw new Error(`Hue "${name}" was not found`);
    const result = Object.fromEntries(
      HueStep.literals.map((step) => {
        const color = value[step];
        if (typeof color !== "string" || !isHex(color)) throw new Error(`Invalid hue color at "hue.${name}.${step}"`);
        return [step, RGBA2.fromHex(color)];
      })
    );
    for (const step of Object.keys(value)) {
      if (!HueStep.literals.includes(Number(step)))
        throw new Error(`Unknown hue step at "hue.${name}.${step}"`);
    }
    cache.set(name, result);
    return result;
  }
  return Object.fromEntries(Object.keys(source).map((name) => [name, resolve(name, [])]));
}
function createResolver(source) {
  const cache = /* @__PURE__ */ new Map();
  function resolve(value, path, stack = []) {
    if (value instanceof RGBA2) return value;
    if (typeof value === "string") return resolveColor(value, path, stack);
    if (typeof value === "number") return value;
    if (!isRecord(value)) throw new Error(`Invalid theme value at "${path}"`);
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [resolvedKey(key), resolve(item, `${path}.${key}`, stack)])
    );
  }
  function resolveColor(value, path, stack) {
    if (value === "transparent") return RGBA2.fromInts(0, 0, 0, 0);
    if (isHex(value)) return RGBA2.fromHex(value);
    if (!value.startsWith("$")) throw new Error(`Invalid color "${value}" at "${path}"`);
    const target = value.slice(1);
    const hit = cache.get(target);
    if (hit) return hit;
    if (stack.includes(target)) throw new Error(`Circular theme reference: ${[...stack, target].join(" -> ")}`);
    const result = resolve(readColor(source, target), target, [...stack, target]);
    if (!(result instanceof RGBA2)) throw new Error(`Theme reference "${value}" at "${path}" is not a color`);
    cache.set(target, result);
    return result;
  }
  return (value, path) => resolve(value, path);
}
function readColor(source, path) {
  const match = /^hue\.(.+)\.(100|200|300|400|500|600|700|800|900)$/.exec(path);
  if (!match?.[1] || !match[2]) return read(source, path);
  const scales = source.hue;
  const scale = isRecord(scales) ? scales[match[1]] : void 0;
  const color = isRecord(scale) ? scale[match[2]] : void 0;
  if (color === void 0) throw new Error(`Theme reference "$${path}" was not found`);
  return color;
}
function resolvedKey(key) {
  if (!key.startsWith("$")) return key;
  const state = key.slice(1);
  return ActionState.literals.includes(state) ? state : key;
}
function read(source, path) {
  const result = path.split(".").reduce((value, key) => isRecord(value) ? value[key] : void 0, source);
  if (result === void 0) throw new Error(`Theme reference "$${path}" was not found`);
  return result;
}
function isHex(value) {
  return /^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.test(value);
}
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value) && !(value instanceof RGBA2);
}

export { parseThemeDocument, resolveThemeDocument, themeDecodeError };
