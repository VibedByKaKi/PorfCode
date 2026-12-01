import { decodeUnknownOption, fromJsonString, Unknown } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { isNone } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const decodeJson = decodeUnknownOption(fromJsonString(Unknown));
function formatExecuteOutput(output) {
  const end = output.search(/\n\n(Warnings|Logs):\n/);
  const result = end === -1 ? output : output.slice(0, end);
  const rest = end === -1 ? void 0 : output.slice(end).trim();
  const json = indentedJson(result);
  return { json, rest, text: rest === void 0 ? json ?? result : `${json ?? result}

${rest}` };
}
function indentedJson(text) {
  if (!text.startsWith("{") && !text.startsWith("[")) return;
  const decoded = decodeJson(text);
  if (isNone(decoded)) return;
  return JSON.stringify(decoded.value, null, 2);
}

export { formatExecuteOutput };
