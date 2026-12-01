import { ExtractionModel, ExtractionAnswers, ExtractionResponse } from './extraction.mjs';
import { totalTokens, JsonObject } from '../protocols/shared.mjs';
import { path } from '../route/endpoint.mjs';
import { inline as inline$1, identity, json } from '../route/media-protocol.mjs';
import { inline } from '../route/media.mjs';
import '../schema/ids.mjs';
import { mergeJsonRecords } from '../schema/options.mjs';
import '../schema/messages.mjs';
import { Usage } from '../schema/events.mjs';
import '../schema/errors.mjs';
import { fn, forEach, fail, succeed, map, mapError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeUnknownEffect, Struct, String, optional, StructWithRest, Number, Boolean, Record } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const route = identity({
  id: "cloudflare-run-extraction",
  name: "Cloudflare Run",
  provider: "cloudflare-workers-ai"
});
const decodeEnvelope = route.decodeJson(
  Struct({
    result: Struct({
      model: String,
      answers: Record(String, JsonObject),
      truncated: optional(Boolean),
      state_text: optional(String),
      usage: optional(
        StructWithRest(
          Struct({
            input_tokens: optional(Number),
            output_tokens: optional(Number)
          }),
          [JsonObject]
        )
      )
    })
  })
);
const protocol = inline$1(route, {
  body: {
    from: (request) => succeed(
      json({
        ...mergeJsonRecords(request.providerOptions, request.http?.body),
        model: request.model.id,
        state: request.input,
        fields: Object.fromEntries(
          Object.entries(request.fields).map(([name, field]) => {
            const { nullThreshold, ...rest } = field;
            return [name, nullThreshold === void 0 ? rest : { ...rest, null_threshold: nullThreshold }];
          })
        ),
        ...request.referenceDate === void 0 ? {} : { reference_date: request.referenceDate }
      })
    )
  },
  response: {
    decode: fn("CloudflareRunExtraction.decodeResponse")(function* (response, context) {
      const output = yield* decodeEnvelope(response);
      const result = output.value.result;
      const answers = yield* forEach(Object.entries(context.request.fields), ([name, field]) => {
        if (!Object.hasOwn(result.answers, name))
          return fail(output.invalid(`${route.name} returned no answer for ${name}`));
        if (!Object.hasOwn(ExtractionAnswers, field.type)) return succeed([name, result.answers[name]]);
        return decodeUnknownEffect(ExtractionAnswers[field.type])(
          result.answers[name]
        ).pipe(
          map((answer) => [name, answer]),
          mapError((cause) => output.invalid(`${route.name} returned an invalid answer for ${name}`, cause))
        );
      });
      return new ExtractionResponse({
        answers: Object.fromEntries(answers),
        usage: result.usage === void 0 ? void 0 : new Usage({
          inputTokens: result.usage.input_tokens,
          outputTokens: result.usage.output_tokens,
          totalTokens: totalTokens(
            result.usage.input_tokens,
            result.usage.output_tokens,
            void 0
          ),
          providerMetadata: { [route.provider]: result.usage }
        }),
        providerMetadata: {
          [route.provider]: {
            model: result.model,
            ...result.truncated === void 0 ? {} : { truncated: result.truncated },
            ...result.state_text === void 0 ? {} : { stateText: result.state_text }
          }
        }
      });
    })
  }
});
const model = (input) => new ExtractionModel({
  id: input.id,
  provider: route.provider,
  transport: input.transport,
  route: inline({
    protocol,
    endpoint: path(({ request }) => `/${request.model.id}`, {
      baseURL: input.baseURL
    }),
    auth: input.auth
  })
});
const CloudflareRunExtraction = { protocol, model };

export { CloudflareRunExtraction, model, protocol };
