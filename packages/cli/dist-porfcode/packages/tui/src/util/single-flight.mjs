function createSingleFlight() {
  const pending = /* @__PURE__ */ new Set();
  return async (key, run) => {
    if (pending.has(key)) return;
    pending.add(key);
    try {
      return await run();
    } finally {
      pending.delete(key);
    }
  };
}

export { createSingleFlight };
