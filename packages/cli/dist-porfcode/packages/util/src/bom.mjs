import * as Bom from "./bom.mjs";
import { fn } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const code = 65279;
const value = String.fromCharCode(code);
function split(text) {
  const stripped = text.replace(/^\uFEFF+/, "");
  return { bom: stripped.length !== text.length, text: stripped };
}
function join(text, bom) {
  const stripped = split(text).text;
  return bom ? value + stripped : stripped;
}
function has(content) {
  return content[0] === 239 && content[1] === 187 && content[2] === 191;
}
function decodeBytes(content) {
  return split(decode(content));
}
function syncBytes(content, bom) {
  const decoded = decode(content);
  const current = split(decoded);
  const canonical = bom ? value + current.text : current.text;
  return { text: current.text, bytes: decoded === canonical ? void 0 : new TextEncoder().encode(canonical) };
}
fn("Bom.readFile")(function* (fs, filepath) {
  return decodeBytes(yield* fs.readFile(filepath));
});
fn("Bom.syncFile")(function* (fs, filepath, bom) {
  const synced = syncBytes(yield* fs.readFile(filepath), bom);
  if (synced.bytes) yield* fs.writeWithDirs(filepath, synced.bytes);
  return synced.text;
});
function decode(content) {
  return new TextDecoder("utf-8", { ignoreBOM: true }).decode(content);
}

export { decodeBytes, has, join, split, syncBytes };
