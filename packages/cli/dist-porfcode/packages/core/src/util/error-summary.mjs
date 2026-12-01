import * as ErrorSummary from "./error-summary.mjs";
import { isNone } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { decodeUnknownOption, Struct, optional, Unknown, Number, Union, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const decode = decodeUnknownOption(
  Struct({
    name: optional(String),
    _tag: optional(String),
    message: optional(String),
    code: optional(Union([String, Number])),
    errno: optional(Number),
    cause: optional(Unknown)
  })
);
function from(error) {
  const errors = [];
  const seen = /* @__PURE__ */ new Set();
  while (error && !seen.has(error) && errors.length < 8) {
    seen.add(error);
    const result = decode(error);
    if (isNone(result)) break;
    errors.push({
      type: result.value._tag ?? (error instanceof Error ? error.name : result.value.name) ?? "unknown",
      message: result.value.message || void 0,
      code: result.value.code,
      errno: result.value.errno
    });
    error = error instanceof Error ? error.cause : result.value.cause;
  }
  return errors;
}

export { from };
