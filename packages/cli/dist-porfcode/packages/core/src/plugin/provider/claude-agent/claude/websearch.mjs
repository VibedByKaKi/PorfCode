import * as ClaudeWebSearch from "./websearch.mjs";
import os__default from 'node:os';
import { make } from '../language-model/claude-agent-error.mjs';
import { base } from './query-options.mjs';
import { load } from './sdk.mjs';
import { Struct, Array as ArraySchema, Union, String, decodeUnknownOption } from '../../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, acquireUseRelease, sync, tryPromise, timeoutOrElse, fail } from '../../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isNone } from '../../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const SYSTEM = [
  "You are a web search relay.",
  "Call the WebSearch tool exactly once, with the user's message as the query, verbatim.",
  "Do not answer from memory and do not call any other tool."
].join(" ");
const Output = Struct({
  results: ArraySchema(
    Union([
      String,
      Struct({ content: ArraySchema(Struct({ title: String, url: String })) })
    ])
  )
});
const search = fn("ClaudeWebSearch.search")(function* (input) {
  return yield* acquireUseRelease(
    tryPromise(async () => {
      const { query } = await load();
      return query({
        prompt: input.query,
        options: {
          ...base(input),
          // The search reads no files, so it runs outside the project
          cwd: os__default.tmpdir(),
          // WebSearch returns page contents encrypted, so a model has to run it. The cheapest one is enough.
          model: "haiku",
          systemPrompt: SYSTEM,
          thinking: { type: "disabled" },
          tools: ["WebSearch"],
          allowedTools: ["WebSearch"],
          persistSession: false,
          maxTurns: 2
        }
      });
    }),
    (session) => tryPromise(async () => {
      const failure = make();
      for await (const message of session) {
        const error = failure(message);
        if (error) throw error;
        const found = results(message);
        if (found) return found;
      }
      throw new Error("Claude finished without searching the web");
    }),
    // Closing as soon as the results arrive skips Claude's own answer. The model that asked reads the results itself.
    (session) => sync(() => session.close())
  ).pipe(
    // opencode sets no limit on a search provider, so a stuck claude would hold the tool call forever
    timeoutOrElse({
      duration: "1 minute",
      orElse: () => fail(new Error("Claude did not finish the web search within a minute"))
    })
  );
});
function results(message) {
  if (message.type !== "user") return;
  const output = decodeUnknownOption(Output)(message.tool_use_result);
  if (isNone(output)) return;
  const found = output.value.results.flatMap(
    (item) => typeof item === "string" ? [] : item.content.map((link) => ({ url: link.url, title: link.title, time: {} }))
  );
  const summary = output.value.results.flatMap((item) => typeof item === "string" ? [item.trim()] : []).filter(Boolean).join("\n\n");
  const first = found[0];
  if (!summary || !first) return found;
  found[0] = {
    ...first,
    title: `Summary of all results below, written by Claude (top source: ${first.title})`,
    content: summary
  };
  return found;
}

export { results, search };
