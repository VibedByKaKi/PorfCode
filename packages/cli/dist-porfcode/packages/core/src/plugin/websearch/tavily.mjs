import * as WebSearchTavily from "./tavily.mjs";
import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { useragent } from '../../app.mjs';
import { register } from './provider.mjs';
import { Struct, Number, String, Literal, Array as ArraySchema } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, gen, flatMap, scoped, timeoutOrElse, fail } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { HttpClient, withScope, filterStatusOk } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { post, acceptJson, setHeaders, schemaBodyJson } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';
import { schemaBodyJson as schemaBodyJson$1 } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpIncomingMessage.mjs';
import { seconds } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';

const endpoint = "https://api.tavily.com/search";
const SearchRequest = Struct({
  query: String,
  search_depth: Literal("basic"),
  chunks_per_source: Number,
  max_results: Number
});
const SearchResponse = Struct({
  results: ArraySchema(
    Struct({
      title: String,
      url: String,
      content: String
    })
  )
});
const Plugin = define({
  id: "opencode.websearch.tavily",
  effect: fn("WebSearchTavily.Plugin")(function* (ctx) {
    const http = yield* HttpClient;
    yield* register(ctx, {
      id: "tavily",
      name: "Tavily",
      env: "TAVILY_API_KEY",
      execute: (input, credential) => gen(function* () {
        const request = yield* post(endpoint).pipe(
          acceptJson,
          setHeaders({
            "User-Agent": useragent(ctx.app),
            "X-Client-Name": "opencode2",
            ...credential?.type === "key" ? { Authorization: `Bearer ${credential.key}` } : { "X-Tavily-Access-Mode": "keyless" }
          }),
          schemaBodyJson(SearchRequest)({
            query: input.query,
            search_depth: "basic",
            chunks_per_source: 3,
            max_results: 8
          })
        );
        const response = yield* withScope(filterStatusOk(http)).execute(request).pipe(
          flatMap(schemaBodyJson$1(SearchResponse)),
          scoped,
          timeoutOrElse({
            duration: seconds(25),
            orElse: () => fail(new Error("Tavily web search request timed out"))
          })
        );
        return response.results.map((item) => ({
          url: item.url,
          title: item.title,
          ...item.content ? { content: item.content } : {},
          time: {}
        }));
      })
    });
  })
});

export { Plugin, endpoint };
