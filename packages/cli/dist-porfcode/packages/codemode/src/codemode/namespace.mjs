const isNamespace = (value) => Object.hasOwn(value, "_tag") && value._tag === "CodeModeNamespace";
const make = (options) => ({
  _tag: "CodeModeNamespace",
  ...options.description === void 0 ? {} : { description: options.description },
  tools: options.tools
});

export { isNamespace, make };
