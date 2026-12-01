const timings = /* @__PURE__ */ new WeakMap();
const defaultEnsureTiming = {
  pollInterval: 25,
  requestTimeout: 2e3,
  spawnDelay: 5e3,
  maxSpawnDelay: 3e4,
  promiseTimeout: 12e4,
  stopPollInterval: 50,
  stopPollAttempts: 100
};
function ensureTiming(options) {
  return timings.get(options) ?? defaultEnsureTiming;
}

export { defaultEnsureTiming, ensureTiming };
