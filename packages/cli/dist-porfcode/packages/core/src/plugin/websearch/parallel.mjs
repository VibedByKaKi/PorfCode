import * as WebSearchParallel from "./parallel.mjs";
import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { useragent } from '../../app.mjs';
import { call } from './mcp.mjs';
import { register } from './provider.mjs';
import { Struct, String, isMaxLength, optional, Array as ArraySchema, NullOr, Int, Record, Json, Literals, Literal } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, gen } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { HttpClient } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';

const endpoint = "https://search.parallel.ai/mcp";
const McpInput = Struct({
  objective: String,
  search_queries: ArraySchema(String),
  model_name: String.check(isMaxLength(100)).pipe(optional)
});
const SearchResponse = Struct({
  search_id: String,
  results: ArraySchema(
    Struct({
      url: String,
      title: NullOr(String).pipe(optional),
      publish_date: NullOr(String).pipe(optional),
      excerpts: ArraySchema(String)
    })
  ),
  warnings: NullOr(
    ArraySchema(
      Struct({
        type: Literals(["spec_validation_warning", "input_validation_warning", "warning"]),
        message: String,
        detail: NullOr(Record(String, Json)).pipe(optional)
      })
    )
  ).pipe(optional),
  usage: NullOr(
    ArraySchema(
      Struct({
        name: String,
        count: Int
      })
    )
  ).pipe(optional),
  session_id: String
});
const McpOutput = Struct({
  content: ArraySchema(Struct({ type: Literal("text"), text: String })),
  structuredContent: SearchResponse
});
const Plugin = define({
  id: "opencode.websearch.parallel",
  effect: fn("WebSearchParallel.Plugin")(function* (ctx) {
    const http = yield* HttpClient;
    yield* register(ctx, {
      id: "parallel",
      name: "Parallel",
      env: "PARALLEL_API_KEY",
      execute: (input, credential) => gen(function* () {
        const result = yield* call(
          http,
          endpoint,
          "web_search",
          { input: McpInput, output: McpOutput },
          {
            objective: input.query,
            search_queries: [input.query]
          },
          {
            "User-Agent": useragent(ctx.app),
            ...credential?.type === "key" ? { Authorization: `Bearer ${credential.key}` } : {}
          }
        );
        return result?.structuredContent.results.map((item) => {
          const published = item.publish_date ? Date.parse(item.publish_date) : void 0;
          return {
            url: item.url,
            ...item.title ? { title: item.title } : {},
            ...item.excerpts.length ? { content: item.excerpts.join("\n\n") } : {},
            time: { ...published !== void 0 && Number.isFinite(published) ? { published } : {} }
          };
        }) ?? [];
      })
    });
  })
});

export { Plugin, endpoint };
