import * as Locale from "./locale.mjs";
import { stringWidth } from './string-width.node.mjs';

function titlecase(str) {
  return str.replace(/\b\w/g, (c) => c.toUpperCase());
}
function time(input) {
  const date = new Date(input);
  return date.toLocaleTimeString(void 0, { timeStyle: "short" });
}
function datetime(input) {
  const date = new Date(input);
  const localTime = time(input);
  const localDate = date.toLocaleDateString();
  return `${localTime} · ${localDate}`;
}
function number(num) {
  if (num >= 999950) {
    return (num / 1e6).toFixed(1) + "M";
  } else if (num >= 1e3) {
    return (num / 1e3).toFixed(1) + "K";
  }
  return num.toString();
}
function truncate(str, len) {
  if (str.length <= len) return str;
  return str.slice(0, len - 1) + "…";
}
const graphemeSegmenter = new Intl.Segmenter(void 0, { granularity: "grapheme" });
function graphemes(str) {
  return Array.from(graphemeSegmenter.segment(str), (item) => item.segment);
}
function takeWidth(str, width) {
  if (width <= 0) return "";
  if (stringWidth(str) <= width) return str;
  const result = [];
  let used = 0;
  for (const segment of graphemes(str)) {
    const next = stringWidth(segment);
    if (used + next > width) break;
    result.push(segment);
    used += next;
  }
  return result.join("");
}
function truncateWidth(str, width) {
  if (width <= 0) return "";
  if (stringWidth(str) <= width) return str;
  if (width === 1) return "…";
  return takeWidth(str, width - 1) + "…";
}
function truncateLeft(str, len) {
  if (str.length <= len) return str;
  return "…" + str.slice(-(len - 1));
}
function truncateMiddle(str, maxLength = 35) {
  if (maxLength <= 0) return "";
  if (str.length <= maxLength) return str;
  const ellipsis = "…";
  const keepStart = Math.ceil((maxLength - ellipsis.length) / 2);
  const keepEnd = Math.floor((maxLength - ellipsis.length) / 2);
  if (keepEnd <= 0) return str.slice(0, keepStart) + ellipsis;
  return str.slice(0, keepStart) + ellipsis + str.slice(-keepEnd);
}

export { datetime, graphemes, number, takeWidth, time, titlecase, truncate, truncateLeft, truncateMiddle, truncateWidth };
