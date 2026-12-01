import * as WebSearchTinyFish from "./tinyfish.mjs";
import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { useragent } from '../../app.mjs';
import { collectBoundedResponseBody } from '../../tool/http-body.mjs';
import { call, MAX_RESPONSE_BYTES } from './mcp.mjs';
import { register } from './provider.mjs';
import { Struct, String, Array as ArraySchema, Literal, fromJsonString, decodeUnknownOption } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, gen, fail, scoped, timeoutOrElse } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { HttpClient, withScope, filterStatusOk } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { getOrUndefined } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { post, accept, setHeaders, schemaBodyJson } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';
import { seconds } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';

const endpoint = "https://agent.tinyfish.ai/mcp";
const McpInput = Struct({
  query: String
});
const McpOutput = Struct({
  content: ArraySchema(Struct({ type: Literal("text"), text: String }))
});
const SearchResponse = fromJsonString(
  Struct({
    results: ArraySchema(
      Struct({
        url: String,
        title: String,
        snippet: String
      })
    )
  })
);
const decodeSearchResponse = decodeUnknownOption(SearchResponse);
const InitializeRequest = Struct({
  jsonrpc: Literal("2.0"),
  id: Literal(1),
  method: Literal("initialize"),
  params: Struct({
    protocolVersion: String,
    capabilities: Struct({}),
    clientInfo: Struct({ name: String, version: String })
  })
});
const InitializedNotification = Struct({
  jsonrpc: Literal("2.0"),
  method: Literal("notifications/initialized")
});
const Plugin = define({
  id: "opencode.websearch.tinyfish",
  effect: fn("WebSearchTinyFish.Plugin")(function* (ctx) {
    const http = yield* HttpClient;
    yield* register(ctx, {
      id: "tinyfish",
      name: "TinyFish",
      env: "TINYFISH_API_KEY",
      execute: (input, credential) => gen(function* () {
        const headers = {
          "User-Agent": useragent(ctx.app),
          ...credential?.type === "key" ? { "X-API-Key": credential.key } : { "X-TinyFish-Access-Mode": "keyless" }
        };
        const session = credential?.type === "key" ? yield* initialize(http, headers) : void 0;
        const result = yield* call(
          http,
          endpoint,
          "search",
          { input: McpInput, output: McpOutput },
          { query: input.query },
          { ...headers, ...session === void 0 ? {} : { "Mcp-Session-Id": session } }
        );
        const content = result?.content.find((item) => item.text);
        const response = content ? getOrUndefined(decodeSearchResponse(content.text)) : void 0;
        return response?.results.map((item) => ({
          url: item.url,
          title: item.title,
          ...item.snippet ? { content: item.snippet } : {},
          time: {}
        })) ?? [];
      })
    });
  })
});
const initialize = (http, headers) => gen(function* () {
  const client = withScope(filterStatusOk(http));
  const request = yield* post(endpoint).pipe(
    accept("application/json, text/event-stream"),
    setHeaders(headers),
    schemaBodyJson(InitializeRequest)({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "opencode", version: "1.0" }
      }
    })
  );
  const response = yield* client.execute(request);
  yield* collectBoundedResponseBody(
    response,
    MAX_RESPONSE_BYTES,
    () => new Error(`initialize response exceeded ${MAX_RESPONSE_BYTES} bytes`)
  );
  const session = response.headers["mcp-session-id"];
  if (session === void 0)
    return yield* fail(new Error("TinyFish MCP initialize did not return an Mcp-Session-Id header"));
  const notification = yield* post(endpoint).pipe(
    accept("application/json, text/event-stream"),
    setHeaders({ ...headers, "Mcp-Session-Id": session }),
    schemaBodyJson(InitializedNotification)({
      jsonrpc: "2.0",
      method: "notifications/initialized"
    })
  );
  yield* client.execute(notification);
  return session;
}).pipe(
  scoped,
  timeoutOrElse({
    duration: seconds(25),
    orElse: () => fail(new Error("TinyFish initialize request timed out"))
  })
);

export { Plugin, endpoint };
