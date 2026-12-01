import { LatexParseError } from './types.mjs';

const DEFAULT_MAX_SOURCE_LENGTH = 1e5;
const DEFAULT_MAX_NESTING_DEPTH = 256;
function resolvePositiveInteger(value, fallback, optionName) {
  if (value === void 0) return fallback;
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new RangeError(`${optionName} must be a positive safe integer`);
  }
  return value;
}
function assertSourceLength(source, maximum, label = "LaTeX source") {
  if (source.length > maximum) {
    throw new LatexParseError(`${label} exceeds the ${maximum}-character limit`, maximum);
  }
}
function assertNestingDepth(source, maximum) {
  let depth = 0;
  let slashRun = 0;
  for (let index = 0; index < source.length; index++) {
    const char = source[index];
    if (char === "\\") {
      slashRun++;
      continue;
    }
    const escaped = slashRun % 2 === 1;
    slashRun = 0;
    if (char === "{" && !escaped) {
      depth++;
      if (depth > maximum) {
        throw new LatexParseError(`LaTeX nesting exceeds the ${maximum}-level limit`, index);
      }
    } else if (char === "}" && !escaped) {
      depth = Math.max(0, depth - 1);
    }
  }
}

export { DEFAULT_MAX_NESTING_DEPTH, DEFAULT_MAX_SOURCE_LENGTH, assertNestingDepth, assertSourceLength, resolvePositiveInteger };
