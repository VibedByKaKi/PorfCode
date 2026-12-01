import * as SimulationOpenAI from "./openai.mjs";
import { HttpClientError, TransportError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientError.mjs';
import { DEFAULT_BASE_URL, PATH, OpenAIChatEvent } from '../../../ai/src/protocols/openai-chat.mjs';
import './network.mjs';
import './simulated-provider.mjs';
import { gen, mapError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { fromWeb } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientResponse.mjs';
import { toReadableStream, map, concat, make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { decodeUnknownEffect, fromJsonString, Json, encodeUnknownSync } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const encodeChunk = encodeUnknownSync(OpenAIChatEvent);
const encoder = new TextEncoder();
const decodeBody = decodeUnknownEffect(fromJsonString(Json));
function chunkOf(item) {
  if (item.type === "textDelta") return { choices: [{ delta: { content: item.text } }] };
  if (item.type === "reasoningDelta") return { choices: [{ delta: { reasoning_content: item.text } }] };
  if (item.type === "toolInputStart")
    return {
      choices: [
        {
          delta: {
            tool_calls: [
              {
                index: item.index,
                id: item.id,
                function: { name: item.name, arguments: "" }
              }
            ]
          }
        }
      ]
    };
  if (item.type === "toolInputDelta")
    return {
      choices: [
        {
          delta: {
            tool_calls: [{ index: item.index, function: { arguments: item.text } }]
          }
        }
      ]
    };
  if (item.type === "toolCall")
    return {
      choices: [
        {
          delta: {
            tool_calls: [
              {
                index: item.index,
                id: item.id,
                function: { name: item.name, arguments: JSON.stringify(item.input) }
              }
            ]
          }
        }
      ]
    };
  return item.chunk;
}
const finishReasonWire = {
  stop: "stop",
  "tool-calls": "tool_calls",
  length: "length",
  "content-filter": "content_filter"
};
function frame(payload) {
  return encoder.encode(`data: ${JSON.stringify(payload)}

`);
}
function sseBody(events) {
  return events.pipe(
    map((event) => {
      if (event.type === "finish")
        return frame(encodeChunk({ choices: [{ delta: {}, finish_reason: finishReasonWire[event.reason] }] }));
      if (event.type === "raw") return frame(event.chunk);
      return frame(encodeChunk(chunkOf(event)));
    }),
    concat(make(encoder.encode("data: [DONE]\n\n")))
  );
}
const route = (provider) => ({
  match: (request, url) => {
    if (request.method !== "POST") return void 0;
    if (url.origin + url.pathname !== DEFAULT_BASE_URL + PATH) return void 0;
    return gen(function* () {
      const body = request.body._tag === "Uint8Array" ? yield* decodeBody(new TextDecoder().decode(request.body.body)).pipe(
        mapError(
          (cause) => new HttpClientError({
            reason: new TransportError({
              request,
              cause,
              description: "Simulation received an invalid OpenAI request body"
            })
          })
        )
      ) : {};
      return fromWeb(
        request,
        new Response(toReadableStream(sseBody(provider.stream({ url: url.toString(), body }))), {
          status: 200,
          headers: { "content-type": "text/event-stream" }
        })
      );
    });
  }
});

export { route };
