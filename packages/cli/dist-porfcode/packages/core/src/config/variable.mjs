import * as ConfigVariable from "./variable.mjs";
import os__default from 'os';
import path__default from 'path';
import { parse } from '../../../../node_modules/.bun/jsonc-parser@3.3.1/node_modules/jsonc-parser/lib/esm/main.mjs';
import { FSUtil } from '../../../util/src/fs-util.mjs';
import { fn, fnUntraced, catch as catch_, logWarning, as } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const replaceEnv = (text, env, escape) => text.replace(/\{env:([^}]+)\}/g, (_, name) => {
  const value = (env?.[name] ?? process.env[name]) || "";
  return escape ? JSON.stringify(value).slice(1, -1) : value;
});
function substituteEnv(text, env) {
  if (!text.includes("{env:")) return text;
  const raw = replaceEnv(text, env, false);
  const errors = [];
  parse(raw, errors, { allowTrailingComma: true });
  if (!errors.length) return raw;
  return replaceEnv(text, env, true);
}
const substitute = fn("ConfigVariable.substitute")(function* (input) {
  if (!input.text.includes("{file:")) return substituteEnv(input.text, input.env);
  const raw = yield* substituteFiles(input, replaceEnv(input.text, input.env, false));
  const errors = [];
  if (input.text.includes("{env:")) parse(raw, errors, { allowTrailingComma: true });
  if (!errors.length) return raw;
  return yield* substituteFiles(input, replaceEnv(input.text, input.env, true));
});
const substituteFiles = fnUntraced(function* (input, text) {
  const fs = yield* FSUtil.Service;
  const configDir = input.type === "path" ? path__default.dirname(input.path) : input.dir;
  const configSource = input.type === "path" ? input.path : input.source;
  let out = "";
  let cursor = 0;
  for (const match of text.matchAll(/\{file:[^}]+\}/g)) {
    const token = match[0];
    const index = match.index;
    out += text.slice(cursor, index);
    const lineStart = text.lastIndexOf("\n", index - 1) + 1;
    const prefix = text.slice(lineStart, index).trimStart();
    if (prefix.startsWith("//")) {
      out += token;
      cursor = index + token.length;
      continue;
    }
    const filePath = token.slice("{file:".length, -1);
    const expandedPath = filePath.startsWith("~/") ? path__default.join(os__default.homedir(), filePath.slice(2)) : filePath;
    const resolvedPath = path__default.resolve(configDir, expandedPath);
    input.references?.add(resolvedPath);
    const fileContent = yield* fs.readFileString(resolvedPath).pipe(
      catch_(
        (cause) => logWarning("config file reference is missing or unreadable", {
          source: configSource,
          reference: token,
          path: resolvedPath,
          cause
        }).pipe(as(""))
      )
    );
    out += JSON.stringify(fileContent.trim()).slice(1, -1);
    cursor = index + token.length;
  }
  return out + text.slice(cursor);
});

export { substitute, substituteEnv };
