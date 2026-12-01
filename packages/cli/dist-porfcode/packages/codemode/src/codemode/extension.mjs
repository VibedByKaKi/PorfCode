import * as Extension from "./extension.mjs";
const make = (options) => {
  for (const [name, value] of Object.entries(options.globals)) {
    if (typeof value !== "function" && (typeof value !== "object" || value === null)) {
      throw new TypeError(`Extension "${options.name}" global "${name}" must be a function or an object.`);
    }
  }
  return {
    name: options.name,
    globals: { ...options.globals },
    ...options.modules === void 0 ? {} : { modules: { ...options.modules } },
    ...options.snapshot === void 0 ? {} : { snapshot: options.snapshot }
  };
};
const asyncGlobals = /* @__PURE__ */ new WeakSet();
const AsyncFunction = (async () => {
}).constructor;
const async = (global) => {
  asyncGlobals.add(global);
  return global;
};
const isAsync = (global) => global instanceof AsyncFunction || asyncGlobals.has(global);
const constructibleGlobals = /* @__PURE__ */ new WeakSet();
const constructible = (global) => {
  constructibleGlobals.add(global);
  return global;
};
const isConstructible = (global) => constructibleGlobals.has(global);

export { async, constructible, isAsync, isConstructible, make };
