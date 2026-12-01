import * as Teardown from "./teardown.mjs";
const entries = /* @__PURE__ */ new Set();
function track(label) {
  const entry = { label, since: Date.now() };
  entries.add(entry);
  return () => {
    entries.delete(entry);
  };
}
function pending(now = Date.now()) {
  return Array.from(entries, (entry) => ({ label: entry.label, ms: now - entry.since }));
}

export { pending, track };
