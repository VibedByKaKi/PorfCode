import * as SessionTitleFallback from "./session-title-fallback.mjs";
const pattern = /^(New session|Child session) - \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
function withTimestampedFallback(info) {
  return info.title ?? fallback(info);
}
function displayLabel(info) {
  if (!info.title) return info.parentID ? "Child session" : "New session";
  return info.title.match(pattern)?.[1] ?? info.title;
}
function isFallbackTitle(title) {
  return title === void 0 || pattern.test(title);
}
function isExactRootFallback(info) {
  return info.title === void 0 || info.title === fallback({ time: info.time });
}
function fallback(info) {
  return `${info.parentID ? "Child" : "New"} session - ${new Date(info.time.created).toISOString()}`;
}

export { displayLabel, isExactRootFallback, isFallbackTitle, withTimestampedFallback };
