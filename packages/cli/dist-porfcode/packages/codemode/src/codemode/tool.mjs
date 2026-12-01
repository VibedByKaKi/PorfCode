const isTool = (value) => value !== void 0 && Object.hasOwn(value, "_tag") && value._tag === "CodeModeTool";
const make = (options) => ({
  _tag: "CodeModeTool",
  description: options.description,
  input: options.input,
  ...options.freeform && { freeform: true },
  output: options.output,
  execute: options.execute
});

export { isTool, make };
