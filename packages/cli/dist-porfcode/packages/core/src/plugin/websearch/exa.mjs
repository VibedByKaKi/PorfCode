import * as WebSearchExa from "./exa.mjs";
import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { call } from './mcp.mjs';
import { register } from './provider.mjs';
import { Struct, String, Number as Number$1, optional, Array as ArraySchema, Literal } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, gen } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { HttpClient } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';

const endpoint = "https://mcp.exa.ai/mcp";
const McpInput = Struct({
  query: String,
  numResults: Number$1.pipe(optional)
});
const McpOutput = Struct({
  content: ArraySchema(
    Struct({
      type: Literal("text"),
      text: String,
      _meta: Struct({ searchTime: Number$1 }).pipe(optional)
    })
  )
});
const Plugin = define({
  id: "opencode.websearch.exa",
  effect: fn("WebSearchExa.Plugin")(function* (ctx) {
    const http = yield* HttpClient;
    yield* register(ctx, {
      id: "exa",
      name: "Exa",
      env: "EXA_API_KEY",
      execute: (input, credential) => gen(function* () {
        const url = new URL(endpoint);
        if (credential?.type === "key") url.searchParams.set("exaApiKey", credential.key);
        const result = yield* call(
          http,
          url.toString(),
          "web_search_exa",
          { input: McpInput, output: McpOutput },
          { query: input.query, numResults: 8 }
        );
        const content = result?.content.find((item) => item.text);
        return content ? parseResults(content.text) : [];
      })
    });
  })
});
function parseResults(text) {
  return text.split(/\n\n---\n\n/).flatMap((block) => {
    const url = block.match(/^URL:\s*(.+)$/m)?.[1]?.trim();
    if (!url) return [];
    const title = block.match(/^Title:\s*(.+)$/m)?.[1]?.trim();
    const publishedText = block.match(/^Published:\s*(.+)$/m)?.[1]?.trim();
    const published = publishedText && publishedText !== "N/A" ? Date.parse(publishedText) : void 0;
    const content = block.match(/^(?:Highlights|Text):\s*\n?([\s\S]*)$/m)?.[1]?.trim();
    return [
      {
        url,
        ...title && title !== "N/A" ? { title } : {},
        ...content ? { content } : {},
        time: { ...published !== void 0 && Number.isFinite(published) ? { published } : {} }
      }
    ];
  });
}

export { Plugin, endpoint };
