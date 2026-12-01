import * as WebSearchTool from "./websearch.mjs";
import '../../../../ai/src/decision.mjs';
import '../../../../ai/src/embedding.mjs';
import '../../../../ai/src/image.mjs';
import '../../../../ai/src/route/media.mjs';
import '../../../../ai/src/schema/ids.mjs';
import '../../../../ai/src/schema/options.mjs';
import '../../../../ai/src/schema/messages.mjs';
import '../../../../ai/src/schema/events.mjs';
import { ToolFailure } from '../../../../ai/src/schema/errors.mjs';
import '../../../../ai/src/route/client.mjs';
import '../../../../ai/src/utils/json.mjs';
import '../../../../ai/src/protocols/shared.mjs';
import '../../../../ai/src/speech.mjs';
import '../../../../ai/src/transcription.mjs';
import '../../../../ai/src/video.mjs';
import '../../../../ai/src/ai.mjs';
import '../../../../ai/src/route/executor.mjs';
import '../../../../ai/src/media.mjs';
import '../../../../ai/src/generation.mjs';
import '../../../../ai/src/provider-error.mjs';
import { Service as Service$3 } from '../../flag.mjs';
import { Service as Service$1 } from '../../form.mjs';
import { Service, invocation } from '../../permission.mjs';
import { Result, Service as Service$2, ProviderRequiredError, DisabledError, RequestError } from '../../websearch.mjs';
import { ToolError } from '../../plugin/websearch/mcp.mjs';
import { Struct, String, Array as ArraySchema, is } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, gen, catchTag, fail, timeoutOrElse, flatMap, mapError, orDie } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isHttpClientError } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientError.mjs';
import { makeUnsafe } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';

const name = "websearch";
const NO_RESULTS = "No search results found. Please try a different query.";
const providerSelectionLock = makeUnsafe(1);
const httpErrors = /* @__PURE__ */ new Map([
  [429, "Web search rate limited (HTTP 429)"],
  [401, "Web search authentication failed (HTTP 401)"]
]);
const description = `Search the web using the user's selected search integration. Use this for current information beyond knowledge cutoff.

The current year is ${(/* @__PURE__ */ new Date()).getFullYear()}. Use this year when searching for recent information or current events.`;
const Input = Struct({
  query: String.annotate({ description: "Websearch query" })
});
const Output = ArraySchema(
  Struct({
    url: Result.fields.url,
    title: Result.fields.title,
    published: Result.fields.time.fields.published,
    content: Result.fields.content
  })
);
const Plugin = {
  id: "opencode.tool.websearch",
  effect: fn("WebSearchTool.Plugin")(function* (ctx) {
    const permission = yield* Service;
    const forms = yield* Service$1;
    const websearch = yield* Service$2;
    const flags = yield* Service$3;
    yield* ctx.tool.transform(
      (editor) => editor.add({
        name,
        // Pinned so quick questions call it without searching the catalog first.
        options: flags.current().full_codemode.enabled ? { codemode: { pinned: true } } : { codemode: false },
        description,
        input: Input,
        output: Output,
        execute: (input, context) => gen(function* () {
          yield* permission.assert({
            action: name,
            resources: [input.query],
            save: ["*"],
            metadata: input,
            ...invocation(context)
          });
          const search = (providerID) => websearch.query(
            { ...input, providerID },
            {
              sessionID: context.sessionID,
              onProvider: (provider) => context.progress({ provider: provider.id })
            }
          );
          const result = yield* search().pipe(
            catchTag("WebSearch.ProviderRequired", () => {
              return providerSelectionLock.withPermit(
                gen(function* () {
                  if (yield* websearch.default()) return;
                  const providers = (yield* ctx.websearch.providers()).data;
                  const defaultProvider = providers[0];
                  if (!defaultProvider) return yield* new ProviderRequiredError();
                  const response = yield* forms.ask({
                    sessionID: context.sessionID,
                    title: "Web Search",
                    metadata: { kind: "websearch.provider" },
                    fields: [
                      {
                        key: "choice",
                        description: "Allow OpenCode to search the web for up-to-date information?",
                        type: "string",
                        required: true,
                        custom: false,
                        options: [
                          {
                            value: "allow",
                            label: `Allow search via ${providers.map((provider2) => provider2.name).join(", ")}`
                          },
                          {
                            value: "choose",
                            label: "Choose another provider"
                          },
                          { value: "disable", label: "Disable web search" }
                        ]
                      }
                    ]
                  });
                  if (response.status === "cancelled")
                    return yield* fail(new Error("Web search cancelled"));
                  if (response.answer.choice === "disable") {
                    yield* websearch.select(false);
                    return yield* new DisabledError();
                  }
                  const selection = response.answer.choice === "choose" ? yield* forms.ask({
                    sessionID: context.sessionID,
                    title: "Choose a web search provider",
                    metadata: { kind: "websearch.provider" },
                    fields: [
                      {
                        key: "provider",
                        description: "Choose a provider for web search.",
                        type: "string",
                        required: true,
                        custom: false,
                        options: providers.map((provider2) => ({
                          value: provider2.id,
                          label: provider2.name
                        }))
                      }
                    ]
                  }) : void 0;
                  if (selection?.status === "cancelled")
                    return yield* fail(new Error("Web search cancelled"));
                  const providerID = selection?.answer.provider ?? "random";
                  if (providerID === "random") {
                    yield* websearch.select("random");
                    return;
                  }
                  const provider = providers.find((provider2) => provider2.id === providerID);
                  if (!provider) return yield* new ProviderRequiredError();
                  yield* websearch.select(provider.id);
                  return provider.id;
                })
              ).pipe(
                timeoutOrElse({
                  duration: "1 minute",
                  orElse: () => fail(new Error("Web search cancelled"))
                }),
                flatMap(search)
              );
            })
          );
          const output = result.results.map((hit) => ({
            url: hit.url,
            ...hit.title === void 0 ? {} : { title: hit.title },
            ...hit.content === void 0 ? {} : { content: hit.content },
            ...hit.time.published === void 0 ? {} : { published: hit.time.published }
          }));
          const content = result.results.length ? result.results.map((result2) => {
            const title = result2.title ?? result2.url;
            const published = result2.time.published ? `
Published: ${new Date(result2.time.published).toISOString()}` : "";
            return `## [${title}](${result2.url})${published}${result2.content ? `

${result2.content}` : ""}`;
          }).join("\n\n") : NO_RESULTS;
          return { output, content, metadata: { provider: result.providerID } };
        }).pipe(
          mapError((error) => {
            const fallback = `Unable to search the web for ${input.query}`;
            if (!is(RequestError)(error)) return new ToolFailure({ message: fallback, error });
            const status = isHttpClientError(error.cause) ? error.cause.response?.status : void 0;
            return new ToolFailure({
              message: is(ToolError)(error.cause) ? `Web search failed: ${error.cause.message}` : status === void 0 ? fallback : httpErrors.get(status) ?? `Web search request failed (HTTP ${status})`,
              error,
              metadata: { provider: error.providerID }
            });
          })
        )
      })
    ).pipe(orDie);
  })
};

export { Input, NO_RESULTS, Plugin, description, name };
