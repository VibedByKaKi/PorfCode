import * as TextBoundary from "./text-boundary.mjs";
function head(text, limit) {
  if (text.length <= limit) return text;
  const code = text.charCodeAt(limit - 1);
  return text.slice(0, code >= 55296 && code <= 56319 ? limit - 1 : limit);
}
function tail(text, limit) {
  if (text.length <= limit) return text;
  const start = text.length - limit;
  const code = text.charCodeAt(start);
  return text.slice(code >= 56320 && code <= 57343 ? start + 1 : start);
}

export { head, tail };
