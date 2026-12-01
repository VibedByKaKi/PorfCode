import * as ConfigMigration from "./migrate.mjs";
import { Info } from '../../../tui/src/config/v1/index.mjs';
import { CommandMap } from '../../../tui/src/config/v1/keybind.mjs';
import { Definitions } from '../../../tui/src/config/keybind.mjs';
import { randomUUID } from 'crypto';
import { parse, applyEdits, modify, parseTree, createScanner } from '../../../../node_modules/.bun/jsonc-parser@3.3.1/node_modules/jsonc-parser/lib/esm/main.mjs';
import path__default from 'path';
import { Info as Info$1, SchemaURL } from './schema.mjs';
import { decodeUnknownOption, Record, Any, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, fnUntraced, gen, as, catchCause, succeed, ensuring, ignore, orElseSucceed, logInfo } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { FileSystem } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FileSystem.mjs';
import { getOrUndefined } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const decodeV1 = decodeUnknownOption(Info);
const decodeInfo = decodeUnknownOption(Info$1);
const decodeRecord = decodeUnknownOption(Record(String, Any));
const LegacyKeybindTargets = new Set(Object.values(CommandMap));
const run = fn("cli.config.migrate")(function* (input) {
  const fs = yield* FileSystem;
  const persist = fnUntraced(function* (text, info) {
    const temp = `${input.file}.${process.pid}.${randomUUID()}.tmp`;
    const cause = yield* gen(function* () {
      yield* fs.makeDirectory(path__default.dirname(input.file), { recursive: true });
      yield* fs.writeFileString(temp, text, { mode: 384 });
      yield* fs.rename(temp, input.file);
    }).pipe(
      as(void 0),
      catchCause((cause2) => succeed(cause2)),
      ensuring(fs.remove(temp).pipe(ignore))
    );
    return cause === void 0 ? { info } : { info, cause };
  });
  if (yield* fs.exists(input.file).pipe(orElseSucceed(() => false))) {
    const text = yield* fs.readFileString(input.file);
    const errors = [];
    const value = parse(text, errors, { allowTrailingComma: true });
    if (errors.length) return;
    const config = getOrUndefined(decodeRecord(value));
    if (config === void 0) return;
    const terminal = getOrUndefined(decodeRecord(config.terminal));
    const legacyCopy = terminal?.copy_on_select;
    const copy = typeof legacyCopy === "boolean" && terminal?.copy === void 0 ? legacyCopy ? "select" : "manual" : void 0;
    const renamed = typeof legacyCopy !== "boolean" ? text : [
      ...copy === void 0 ? [] : [{ path: ["terminal", "copy"], value: copy }],
      { path: ["terminal", "copy_on_select"], value: void 0 }
    ].reduce(
      (text2, edit) => applyEdits(
        text2,
        modify(text2, edit.path, edit.value, { formattingOptions: { tabSize: 2, insertSpaces: true } })
      ),
      text
    );
    const keybinds = getOrUndefined(decodeRecord(config.keybinds));
    const updated = keybinds === void 0 ? renamed : Object.keys(keybinds).reduce(
      (text2, name) => {
        const target = CommandMap[name] ?? (name in Definitions || LegacyKeybindTargets.has(name) ? name : void 0);
        if (target === void 0) return text2;
        const properties = findKeybindProperties(text2, name);
        if (!properties.length) return text2;
        const remove = !(target in Definitions) || target !== name && target in keybinds;
        const cleaned = properties.slice(0, remove ? properties.length : -1).reduce((text3) => {
          const property = findKeybindProperties(text3, name)[0];
          return property === void 0 ? text3 : removeProperty(text3, property);
        }, text2);
        if (remove) return cleaned;
        if (target === name) return cleaned;
        const key = findKeybindProperties(cleaned, name)[0]?.children?.[0];
        if (key === void 0) return text2;
        return cleaned.slice(0, key.offset) + JSON.stringify(target) + cleaned.slice(key.offset + key.length);
      },
      findKeybindObjects(renamed).slice(0, -1).reduce((text2) => {
        const property = findKeybindObjects(text2)[0];
        return property === void 0 ? text2 : removeProperty(text2, property);
      }, renamed)
    );
    if (updated === text) return;
    const updatedErrors = [];
    const info = getOrUndefined(decodeInfo(parse(updated, updatedErrors, { allowTrailingComma: true })));
    if (updatedErrors.length || info === void 0) return;
    return yield* persist(updated, info);
  }
  const legacyValue = yield* readJson(path__default.join(input.config, "tui.json"));
  const legacy = getOrUndefined(decodeV1(legacyValue));
  const kv = yield* readJson(path__default.join(input.state, "kv.json"));
  const values = migrateV1(legacy, kv ?? {});
  if (!Object.keys(values).length) return;
  const migrated = { $schema: SchemaURL, ...values };
  const result = yield* persist(JSON.stringify(migrated, null, 2) + "\n", migrated);
  if (result.cause === void 0)
    yield* logInfo("migrated cli config", {
      from: [
        legacyValue === void 0 ? void 0 : path__default.join(input.config, "tui.json"),
        kv === void 0 ? void 0 : path__default.join(input.state, "kv.json")
      ].filter(Boolean),
      to: input.file
    });
  return result;
});
function findKeybindProperties(text, name) {
  const keybinds = findKeybindObjects(text).at(-1)?.children?.[1];
  return keybinds?.children?.filter((property) => property.children?.[0]?.value === name) ?? [];
}
function findKeybindObjects(text) {
  const tree = parseTree(text);
  if (tree === void 0) return [];
  return tree.children?.filter((property) => property.children?.[0]?.value === "keybinds") ?? [];
}
function removeProperty(text, property) {
  const properties = property.parent?.children ?? [];
  const index = properties.indexOf(property);
  const end = property.offset + property.length;
  const next = properties[index + 1];
  if (next) {
    const comma2 = findComma(text, end, next.offset);
    if (comma2 !== void 0) return text.slice(0, property.offset) + text.slice(end, comma2) + text.slice(comma2 + 1);
  }
  const previous = properties[index - 1];
  if (previous) {
    const comma2 = findComma(text, previous.offset + previous.length, property.offset);
    if (comma2 !== void 0) return text.slice(0, comma2) + text.slice(comma2 + 1, property.offset) + text.slice(end);
  }
  const comma = findComma(text, end, (property.parent?.offset ?? 0) + (property.parent?.length ?? 0));
  if (comma !== void 0) return text.slice(0, property.offset) + text.slice(end, comma) + text.slice(comma + 1);
  return text.slice(0, property.offset) + text.slice(end);
}
function findComma(text, start, end) {
  const scanner = createScanner(text, false);
  scanner.setPosition(start);
  while (true) {
    scanner.scan();
    const offset = scanner.getTokenOffset();
    if (scanner.getTokenLength() === 0 || offset >= end) return;
    if (text[offset] === ",") return offset;
  }
}
function migrateV1(legacy, kv) {
  const plugins = [
    ...legacy?.plugin?.map(
      (plugin) => typeof plugin === "string" ? plugin : { package: plugin[0], options: plugin[1] }
    ) ?? [],
    ...Object.entries(legacy?.plugin_enabled ?? {}).map(([id, enabled]) => enabled ? id : `-${id}`)
  ];
  const themeName = legacy?.theme ?? kv.theme;
  const themeMode = kv.theme_mode_lock;
  const attentionSoundPack = kv.attention_sound_pack;
  const diffView = kv.diff_viewer_view ?? (legacy?.diff_style === "stacked" ? "unified" : void 0);
  const thinking = kv.thinking_mode ?? (kv.thinking_visibility === void 0 ? void 0 : kv.thinking_visibility ? "show" : "hide");
  const keybinds = legacy?.keybinds === void 0 ? void 0 : Object.fromEntries(
    Object.entries(legacy.keybinds).flatMap(([name, value]) => {
      const target = CommandMap[name] ?? name;
      if (!(target in Definitions)) return [];
      return [[target, value]];
    })
  );
  return {
    ...themeName !== void 0 || themeMode !== void 0 ? {
      theme: {
        ...themeName === void 0 ? {} : { name: themeName },
        ...themeMode === void 0 ? {} : { mode: themeMode }
      }
    } : {},
    ...keybinds === void 0 ? {} : { keybinds },
    ...plugins.length ? { plugins } : {},
    ...legacy?.leader_timeout === void 0 ? {} : { leader: { timeout: legacy.leader_timeout } },
    ...legacy?.scroll_speed === void 0 && legacy?.scroll_acceleration?.enabled === void 0 ? {} : {
      scroll: {
        ...legacy.scroll_speed === void 0 ? {} : { speed: legacy.scroll_speed },
        ...legacy.scroll_acceleration?.enabled === void 0 ? {} : { acceleration: legacy.scroll_acceleration.enabled }
      }
    },
    ...legacy?.attention === void 0 && attentionSoundPack === void 0 ? {} : {
      attention: {
        ...legacy?.attention,
        ...attentionSoundPack === void 0 ? {} : { sound_pack: attentionSoundPack }
      }
    },
    ...legacy?.diff_style === void 0 && kv.diff_wrap_mode === void 0 && kv.diff_viewer_show_file_tree === void 0 && kv.diff_viewer_single_patch === void 0 && diffView === void 0 ? {} : {
      diffs: {
        ...kv.diff_wrap_mode === void 0 ? {} : { wrap: kv.diff_wrap_mode },
        ...kv.diff_viewer_show_file_tree === void 0 ? {} : { tree: kv.diff_viewer_show_file_tree },
        ...kv.diff_viewer_single_patch === void 0 ? {} : { single: kv.diff_viewer_single_patch },
        ...diffView === void 0 ? {} : { view: diffView }
      }
    },
    ...kv.terminal_title_enabled === void 0 ? {} : { terminal: { title: kv.terminal_title_enabled } },
    ...kv.file_context_enabled === void 0 && kv.paste_summary_enabled === void 0 ? {} : {
      prompt: {
        ...kv.file_context_enabled === void 0 ? {} : { editor: kv.file_context_enabled },
        ...kv.paste_summary_enabled === void 0 ? {} : { paste: kv.paste_summary_enabled ? "compact" : "full" }
      }
    },
    ...kv.sidebar === void 0 && kv.scrollbar_visible === void 0 && thinking === void 0 && kv.exploration_grouping === void 0 ? {} : {
      session: {
        ...kv.sidebar === void 0 ? {} : { sidebar: kv.sidebar },
        ...kv.scrollbar_visible === void 0 ? {} : { scrollbar: kv.scrollbar_visible },
        ...thinking === void 0 ? {} : { thinking },
        ...kv.exploration_grouping === void 0 ? {} : { grouping: kv.exploration_grouping ? "auto" : "none" }
      }
    },
    ...kv.animations_enabled === void 0 ? {} : { animations: kv.animations_enabled },
    ...legacy?.mouse === void 0 ? {} : { mouse: legacy.mouse },
    ...legacy?.cursor === void 0 ? {} : { cursor: legacy.cursor }
  };
}
const readJson = fnUntraced(function* (target) {
  const fs = yield* FileSystem;
  const text = yield* fs.readFileString(target).pipe(orElseSucceed(() => void 0));
  if (text === void 0) return void 0;
  const errors = [];
  const value = parse(text, errors, { allowTrailingComma: true });
  if (errors.length) return void 0;
  return getOrUndefined(decodeRecord(value));
});

export { migrateV1, run };
