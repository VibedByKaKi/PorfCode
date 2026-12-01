import * as WebSearchMcp from "./mcp.mjs";
import { isRecord } from '../../../../util/src/record.mjs';
import { collectBoundedResponseBody } from '../../tool/http-body.mjs';
import { TaggedError, String, decodeUnknownOption, fromJsonString, Unknown, Struct, Array as ArraySchema, optional, Boolean, Literal, decodeUnknownEffect } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { gen, scoped, timeoutOrElse, fail, undefined as undefined_, map } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { post, accept, setHeaders, schemaBodyJson } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';
import { withScope, filterStatusOk } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { seconds } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { getOrUndefined } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const MAX_RESPONSE_BYTES = 256 * 1024;
const decodeMessage = decodeUnknownOption(fromJsonString(Unknown));
class ToolError extends TaggedError()("WebSearchMcp.ToolError", {
  message: String
}) {
}
const ToolStatus = Struct({
  isError: Boolean.pipe(optional),
  content: ArraySchema(Struct({ text: String.pipe(optional) })).pipe(optional)
});
const parseResponse = (body, result) => {
  const decode = decodeUnknownEffect(Struct({ result }));
  const parse = (payload) => {
    const trimmed = payload.trim();
    if (!trimmed.startsWith("{")) return undefined_;
    const message = getOrUndefined(decodeMessage(trimmed));
    if (!isRecord(message) || !("id" in message) || "method" in message) return undefined_;
    if (isRecord(message.error))
      return fail(
        new Error(typeof message.error.message === "string" ? message.error.message : "MCP request failed")
      );
    if (!("result" in message)) return undefined_;
    return decode(message).pipe(map((response) => response.result));
  };
  return gen(function* () {
    const trimmed = body.trim();
    const direct = trimmed ? yield* parse(trimmed) : void 0;
    if (direct) return direct;
    for (const line of body.split("\n")) {
      if (!line.startsWith("data: ")) continue;
      const data = yield* parse(line.substring(6));
      if (data) return data;
    }
  });
};
const call = (http, url, tool, schema, value, headers = {}) => gen(function* () {
  const request = yield* post(url).pipe(
    accept("application/json, text/event-stream"),
    setHeaders(headers),
    schemaBodyJson(
      Struct({
        jsonrpc: Literal("2.0"),
        id: Literal(1),
        method: Literal("tools/call"),
        params: Struct({ name: String, arguments: schema.input })
      })
    )({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: tool, arguments: value }
    })
  );
  return yield* gen(function* () {
    const response = yield* withScope(filterStatusOk(http)).execute(request);
    const body = yield* collectBoundedResponseBody(
      response,
      MAX_RESPONSE_BYTES,
      () => new Error(`${tool} response exceeded ${MAX_RESPONSE_BYTES} bytes`)
    );
    const text = body.toString("utf8");
    const status = yield* parseResponse(text, ToolStatus);
    if (status?.isError)
      return yield* new ToolError({
        message: status.content?.flatMap((item) => item.text ? [item.text] : []).join("\n") || `${tool} returned an error`
      });
    return yield* parseResponse(text, schema.output);
  }).pipe(
    scoped,
    timeoutOrElse({
      duration: seconds(25),
      orElse: () => fail(new Error(`${tool} request timed out`))
    })
  );
});

export { MAX_RESPONSE_BYTES, ToolError, call, parseResponse };
