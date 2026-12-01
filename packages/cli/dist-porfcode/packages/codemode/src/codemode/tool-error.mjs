import { TaggedError, String, optionalKey, Defect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class ToolError extends TaggedError()("ToolError", {
  message: String,
  cause: optionalKey(Defect())
}) {
}
const toolError = (message, cause) => new ToolError({ message, ...{}  });

export { ToolError, toolError };
