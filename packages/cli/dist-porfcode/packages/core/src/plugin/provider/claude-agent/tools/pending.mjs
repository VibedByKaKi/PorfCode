import * as PendingTools from "./pending.mjs";
function make() {
  const calls = /* @__PURE__ */ new Map();
  const replacements = /* @__PURE__ */ new Map();
  let next;
  function expect(id, name) {
    const saved = calls.get(id);
    const call = saved ?? { name, result: Promise.withResolvers() };
    if (!saved) calls.set(id, call);
    if (call.name !== name) throw new Error(`Mismatched Claude tool call ${id}`);
    return call;
  }
  return {
    expect,
    before(id, name) {
      expect(id, name);
      next = id;
    },
    async call(name) {
      const id = next;
      next = void 0;
      if (!id) throw new Error("Claude invoked an OpenCode tool without its PreToolUse ID");
      const call = expect(id, name);
      const result = await call.result.promise;
      if (result.replacement) replacements.set(id, result.replacement);
      calls.delete(id);
      return result.mcp;
    },
    resolve(id, result) {
      const call = calls.get(id);
      if (!call) throw new Error(`No waiting Claude tool call ${id}`);
      call.result.resolve(result);
    },
    after(id) {
      const replacement = replacements.get(id);
      replacements.delete(id);
      return replacement;
    },
    // Call only after interrupt-and-drain; resolving these handlers earlier can start another model call.
    clear() {
      for (const call of calls.values()) {
        call.result.resolve({
          mcp: { isError: true, content: [{ type: "text", text: "Cancelled by user." }] },
          replacement: void 0
        });
      }
      calls.clear();
      replacements.clear();
      next = void 0;
    }
  };
}

export { make };
