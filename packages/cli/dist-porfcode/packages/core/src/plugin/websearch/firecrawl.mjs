import * as WebSearchFirecrawl from "./firecrawl.mjs";
import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { useragent } from '../../app.mjs';
import { call } from './mcp.mjs';
import { register } from './provider.mjs';
import { Struct, String, Number, optional, Array as ArraySchema, Literal, fromJsonString, Boolean, NullOr, decodeUnknownOption } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, gen } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { HttpClient } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { getOrUndefined } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const endpoint = "https://mcp.firecrawl.dev/v2/mcp";
const McpInput = Struct({
  query: String,
  limit: Number.pipe(optional)
});
const McpOutput = Struct({
  content: ArraySchema(Struct({ type: Literal("text"), text: String }))
});
const SearchResponse = fromJsonString(
  Struct({
    success: Boolean,
    data: Struct({
      web: ArraySchema(
        Struct({
          url: String,
          title: NullOr(String).pipe(optional),
          description: NullOr(String).pipe(optional)
        })
      )
    })
  })
);
const decodeSearchResponse = decodeUnknownOption(SearchResponse);
const Plugin = define({
  id: "opencode.websearch.firecrawl",
  effect: fn("WebSearchFirecrawl.Plugin")(function* (ctx) {
    const http = yield* HttpClient;
    yield* register(ctx, {
      id: "firecrawl",
      name: "Firecrawl",
      env: "FIRECRAWL_API_KEY",
      execute: (input, credential) => gen(function* () {
        const result = yield* call(
          http,
          endpoint,
          "firecrawl_search",
          { input: McpInput, output: McpOutput },
          { query: input.query, limit: 8 },
          {
            "User-Agent": useragent(ctx.app),
            ...credential?.type === "key" ? { Authorization: `Bearer ${credential.key}` } : {}
          }
        );
        const content = result?.content.find((item) => item.text);
        const response = content ? getOrUndefined(decodeSearchResponse(content.text)) : void 0;
        return response?.data.web.map((item) => ({
          url: item.url,
          ...item.title ? { title: item.title } : {},
          ...item.description ? { content: item.description } : {},
          time: {}
        })) ?? [];
      })
    });
  })
});

export { Plugin, endpoint };
