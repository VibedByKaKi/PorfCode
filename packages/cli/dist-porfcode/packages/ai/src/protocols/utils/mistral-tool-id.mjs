import * as MistralToolID from "./mistral-tool-id.mjs";
const valid = /^[A-Za-z0-9]{9}$/;
const hash = (value) => {
  const hash2 = (seed) => {
    let result = seed;
    for (const char of value) result = Math.imul(result ^ char.charCodeAt(0), 16777619);
    return (result >>> 0).toString(36);
  };
  return `${hash2(2166136261).padStart(7, "0")}${hash2(2246822519).padStart(7, "0")}`.slice(-9);
};
const normalizer = (request) => {
  const ids = request.messages.flatMap(
    (message) => message.content.flatMap((part) => part.type === "tool-call" || part.type === "tool-result" ? [part.id] : [])
  );
  const used = new Set(ids.filter((id) => valid.test(id)));
  const normalized = /* @__PURE__ */ new Map();
  return (id) => {
    if (valid.test(id)) return id;
    const previous = normalized.get(id);
    if (previous) return previous;
    let attempt = 0;
    let candidate = hash(id);
    while (used.has(candidate)) candidate = hash(`${id}:${++attempt}`);
    used.add(candidate);
    normalized.set(id, candidate);
    return candidate;
  };
};

export { hash, normalizer, valid };
