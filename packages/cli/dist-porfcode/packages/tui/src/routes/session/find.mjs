import { stringWidth } from '../../util/string-width.node.mjs';
import { resolvePart } from './rows.mjs';

function findParts(rows, message) {
  return rows.flatMap((row) => {
    if (row.type === "message") {
      const item2 = message(row.messageID);
      if (item2?.type === "user") return item2.text ? [{ messageID: item2.id, partID: "message", text: item2.text }] : [];
      if (item2?.type !== "compaction") return [];
      const text = (item2.status !== "failed" ? item2.summary : item2.error.type === "aborted" ? "" : item2.error.message).trim();
      return text ? [{ messageID: item2.id, partID: "message", text }] : [];
    }
    if (row.type !== "part") return [];
    const item = message(row.ref.messageID);
    if (item?.type !== "assistant") return [];
    const part = resolvePart(item, row.ref.partID);
    return part?.type === "text" ? [{ messageID: item.id, partID: row.ref.partID, text: part.text.trim() }] : [];
  });
}
function findPattern(query) {
  const text = Array.from(
    query.trim(),
    (char) => char.toLowerCase().length === char.length ? char.toLowerCase() : char
  ).join("");
  if (!text) return;
  return new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "giu");
}
function findRanges(text, pattern) {
  if (!pattern) return [];
  return [...text.matchAll(pattern)].map((match) => ({ start: match.index, end: match.index + match[0].length }));
}
function sameFindMatch(a, b) {
  return !!a && !!b && a.messageID === b.messageID && a.partID === b.partID && a.occurrence === b.occurrence;
}
function findMatches(parts, pattern, shown = () => void 0) {
  if (!pattern) return [];
  return parts.flatMap(
    (part) => Array.from({ length: shown(part) ?? findRanges(part.text, pattern).length }, (_, occurrence) => ({
      messageID: part.messageID,
      partID: part.partID,
      occurrence
    }))
  );
}
function displayRanges(chunks, sources, ranges) {
  if (sources.length !== chunks.length) return [];
  let length = 0;
  const starts = chunks.map((chunk) => {
    const start = length;
    length += chunk.text.length;
    return start;
  });
  const verbatim = (index) => chunks[index].text.length === sources[index].end - sources[index].start;
  const startOf = (offset) => {
    const index = sources.findIndex((source2) => source2.end > offset);
    if (index === -1) return length;
    const source = sources[index];
    return starts[index] + (offset > source.start && verbatim(index) ? offset - source.start : 0);
  };
  const endOf = (offset) => {
    const index = sources.findLastIndex((source2) => source2.start < offset);
    if (index === -1) return 0;
    const source = sources[index];
    return starts[index] + (offset < source.end && verbatim(index) ? offset - source.start : chunks[index].text.length);
  };
  return ranges.flatMap((range) => {
    const start = startOf(range.start);
    const end = endOf(range.end);
    return end > start ? [{ ...range, start, end }] : [];
  });
}
function paintChunks(chunks, ranges, paint) {
  let offset = 0;
  return chunks.flatMap((chunk) => {
    const start = offset;
    offset += chunk.text.length;
    const covering = ranges.filter((range) => range.start < offset && range.end > start);
    if (covering.length === 0) return [chunk];
    const cuts = [
      start,
      ...covering.flatMap((range) => [Math.max(range.start, start), Math.min(range.end, offset)]),
      offset
    ];
    return cuts.slice(1).flatMap((end, index) => {
      const text = chunk.text.slice(cuts[index] - start, end - start);
      if (!text) return [];
      return [index % 2 ? paint({ ...chunk, text }, covering[(index - 1) / 2]) : { ...chunk, text }];
    });
  });
}
function offsetRow(info, text, offset) {
  const lines = text.slice(0, offset).split("\n");
  const line = lines.length - 1;
  const column = stringWidth(lines[line]);
  const first = info.lineSources.indexOf(line);
  if (first === -1) return 0;
  const wraps = info.lineSources.slice(first).findIndex((source, index) => {
    if (index === 0) return false;
    return source !== line || info.lineStartCols[first + index] - info.lineStartCols[first] > column;
  });
  return wraps === -1 ? info.lineSources.length - 1 : first + wraps - 1;
}

export { displayRanges, findMatches, findParts, findPattern, findRanges, offsetRow, paintChunks, sameFindMatch };
