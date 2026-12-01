import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { measureEditText2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';

const graphemes = new Intl.Segmenter(void 0, { granularity: "grapheme" });
function promptOffsetIndex(value, offset, widthMethod) {
  const boundaries = [...Array.from(graphemes.segment(value), (part) => part.index), value.length];
  let low = 0;
  let high = boundaries.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (measureEditText2(value.slice(0, boundaries[middle]), { widthMethod }) > offset) {
      high = middle - 1;
      continue;
    }
    low = middle;
  }
  return boundaries[low];
}
function mentionTriggerIndex(text, widthMethod) {
  const index = text.lastIndexOf("@");
  if (index === -1) return;
  const before = index === 0 ? void 0 : text[index - 1];
  const query = text.slice(index);
  if ((before === void 0 || /\s/.test(before)) && !/\s/.test(query)) {
    return measureEditText2(text.slice(0, index), { widthMethod });
  }
}
function slashTriggerIndex(text, widthMethod) {
  for (let index = text.lastIndexOf("/"); index >= 0; index = text.lastIndexOf("/", index - 1)) {
    const before = index === 0 ? void 0 : text[index - 1];
    const query = text.slice(index);
    if (before !== void 0 && !/\s/.test(before)) continue;
    if (/\s/.test(query) || query.slice(1).includes("/")) return;
    return measureEditText2(text.slice(0, index), { widthMethod });
  }
}

export { mentionTriggerIndex, promptOffsetIndex, slashTriggerIndex };
