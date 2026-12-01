import * as VcsPatch from "./patch.mjs";
import { formatPatch, structuredPatch } from '../../../../node_modules/.bun/diff@8.0.4/node_modules/diff/libesm/patch/create.mjs';

const PATCH_CONTEXT_LINES = 2147483647;
const MAX_PATCH_BYTES = 1e7;
const MAX_TOTAL_PATCH_BYTES = 1e7;
const emptyPatch = (file) => formatPatch(structuredPatch(file, file, "", "", "", "", { context: 0 }));
const addPatch = (file, content) => formatPatch(structuredPatch(file, file, "", content, "", "", { context: 0 }));
const deletePatch = (file, content) => formatPatch(structuredPatch(file, file, content, "", "", "", { context: 0 }));
const countPatch = (patch) => {
  let additions = 0;
  let deletions = 0;
  for (const line of patch.split("\n")) {
    if (line.startsWith("+") && !line.startsWith("+++")) additions++;
    else if (line.startsWith("-") && !line.startsWith("---")) deletions++;
  }
  return { additions, deletions };
};
const parseQuotedPath = (value) => {
  let out = "";
  for (let idx = 1; idx < value.length; idx++) {
    const char = value[idx];
    if (char === '"') return { value: out, end: idx + 1 };
    if (char !== "\\") {
      out += char;
      continue;
    }
    const next = value[++idx];
    if (next === "t") out += "	";
    else if (next === "n") out += "\n";
    else if (next === "r") out += "\r";
    else if (next === '"' || next === "\\") out += next;
    else out += next ?? "";
  }
};
const parsePathToken = (value) => {
  if (!value.startsWith('"')) return value.split("	")[0];
  return parseQuotedPath(value)?.value ?? value;
};
const fileFromDiffPath = (value) => {
  if (!value || value === "/dev/null") return;
  const file = parsePathToken(value);
  if (file.startsWith("a/") || file.startsWith("b/")) return file.slice(2);
  return file;
};
const fileFromGitHeader = (header) => {
  if (header.startsWith('"')) {
    const first = parseQuotedPath(header);
    const second = first ? header.slice(first.end).trimStart() : void 0;
    if (!second) return;
    if (!second.startsWith('"')) return fileFromDiffPath(second);
    return fileFromDiffPath(parseQuotedPath(second)?.value);
  }
  const separator = header.indexOf(" b/");
  if (separator === -1) return;
  return fileFromDiffPath(header.slice(separator + 1));
};
const fileFromPatchChunk = (chunk) => {
  const next = /^\+\+\+ (.+)$/m.exec(chunk)?.[1];
  const before = /^--- (.+)$/m.exec(chunk)?.[1];
  const file = fileFromDiffPath(next) ?? fileFromDiffPath(before);
  if (file) return file;
  const header = /^diff --git (.+)$/m.exec(chunk)?.[1];
  return fileFromGitHeader(header ?? "");
};
const splitGitPatch = (patch) => {
  const starts = [...patch.text.matchAll(/(?:^|\n)diff --git /g)].map(
    (match) => match[0].startsWith("\n") ? match.index + 1 : match.index
  );
  const chunks = starts.map((start, index) => patch.text.slice(start, starts[index + 1] ?? patch.text.length));
  if (!patch.truncated) return chunks;
  return chunks.slice(0, -1);
};
const chunksByFile = (patch, fallback) => splitGitPatch(patch).reduce((acc, chunk, index) => {
  const file = fileFromPatchChunk(chunk) ?? fallback(index);
  if (!file) return acc;
  acc.set(file, (acc.get(file) ?? "") + chunk);
  return acc;
}, /* @__PURE__ */ new Map());

export { MAX_PATCH_BYTES, MAX_TOTAL_PATCH_BYTES, PATCH_CONTEXT_LINES, addPatch, chunksByFile, countPatch, deletePatch, emptyPatch, splitGitPatch };
