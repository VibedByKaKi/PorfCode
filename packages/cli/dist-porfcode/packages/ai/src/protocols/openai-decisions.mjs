import { DecisionResponse, DecisionUsage } from '../decision.mjs';
import { make, protocol as protocol$1 } from '../route/decision.mjs';
import { path } from '../route/endpoint.mjs';
import { identity } from '../route/media-protocol.mjs';
import '../schema/ids.mjs';
import { mergeJsonRecords } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import { AIError, UnsupportedOperationError } from '../schema/errors.mjs';
import { encodeJson } from '../utils/json.mjs';
import { mapUsage, OpenResponsesUsage } from './open-responses.mjs';
import { validateWith, mediaReference } from './shared.mjs';
import { fn, forEach, succeed, fail, map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeUnknownEffect, Struct, String, optional, Array as ArraySchema, Union, Literal, Number, Int, isBetween, Boolean } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ID = "openai-decisions";
const NAME = "OpenAI Decisions";
const DEFAULT_BASE_URL = "https://api.openai.com/v1";
const PATH = "/decisions";
const Options = Struct({
  promptCacheKey: optional(String),
  promptCacheOptions: optional(
    Struct({ mode: optional(String), ttl: optional(String) })
  ),
  safetyIdentifier: optional(String)
});
const Probability = Number.check(isBetween({ minimum: 0, maximum: 1 }));
const ChoiceValue = Union([String, Boolean]);
const Answer = Union([
  Struct({ type: Literal("predicate"), name: String, probability: Probability }),
  Struct({
    type: Literal("choice"),
    name: String,
    choice: ChoiceValue,
    probabilities: ArraySchema(Struct({ value: ChoiceValue, probability: Probability })),
    confidence: Probability
  }),
  Struct({
    type: Literal("score"),
    name: String,
    score: Number,
    probabilities: ArraySchema(Struct({ value: Int, label: String, probability: Probability })),
    confidence: Probability
  }),
  Struct({ type: Literal("refusal"), name: String, message: optional(String) })
]);
const Response = Struct({
  model: String,
  answers: ArraySchema(Answer),
  usage: optional(OpenResponsesUsage)
});
const decodeOptions = validateWith(decodeUnknownEffect(Options));
const fromRequest = fn("OpenAIDecisions.fromRequest")(function* (request) {
  const options = yield* decodeOptions(request.providerOptions ?? {});
  const { promptCacheKey: _, promptCacheOptions: __, safetyIdentifier: ___, ...native } = request.providerOptions ?? {};
  return {
    ...mergeJsonRecords(
      {
        prompt_cache_key: options.promptCacheKey,
        prompt_cache_options: options.promptCacheOptions,
        safety_identifier: options.safetyIdentifier,
        ...native
      },
      request.http?.body
    ),
    model: request.model.id,
    input: [{ role: "user", content: yield* forEach(request.input, (part) => inputPart(request, part)) }],
    questions: request.questions.map((question) => {
      if (question.type !== "predicate") return question;
      const meanings = [
        question.criteria?.true === void 0 ? [] : [`True means: ${question.criteria.true}`],
        question.criteria?.false === void 0 ? [] : [`False means: ${question.criteria.false}`]
      ].flat();
      return {
        name: question.name,
        type: question.type,
        instructions: meanings.length === 0 ? question.instructions : `${question.instructions}

${meanings.join("\n")}`
      };
    })
  };
});
const inputPart = (request, part) => {
  if (part.type === "text") return succeed({ type: "input_text", text: part.text });
  if (part.type === "json")
    return succeed(
      isObject(part.value) || Array.isArray(part.value) && part.value.every(isObject) ? { type: "input_json", data: part.value } : { type: "input_text", text: encodeJson(part.value) }
    );
  if (part.media.kind !== "image")
    return fail(
      new AIError({
        reason: new UnsupportedOperationError({
          operation: "decision.media",
          provider: request.model.provider,
          route: request.model.route.id,
          message: `${NAME} takes images only; got ${part.media.kind} media`
        })
      })
    );
  return mediaReference(part.media, void 0, `${NAME} image input`).pipe(
    map((reference) => ({ type: "input_image", image_url: reference.value }))
  );
};
const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const decodeDocument = identity({ id: ID, name: NAME, provider: "openai" }).decodeJson(Response);
const protocol = protocol$1({
  id: ID,
  name: NAME,
  body: { from: fromRequest },
  response: {
    decode: fn("OpenAIDecisions.decodeResponse")(function* (response, context) {
      const output = yield* decodeDocument(response);
      const answers = output.value.answers.map(
        (answer) => answer.type === "refusal" ? {
          name: answer.name,
          type: "error",
          reason: "refusal",
          ...answer.message === void 0 ? {} : { message: answer.message }
        } : answer
      );
      const byName = new Map(answers.map((answer) => [answer.name, answer]));
      const ordered = context.request.questions.flatMap((question) => byName.get(question.name) ?? []);
      const usage = mapUsage(output.value.usage, context.providerMetadataKey);
      return new DecisionResponse({
        answers: ordered.length === answers.length ? ordered : answers,
        usage: usage === void 0 ? void 0 : new DecisionUsage({
          inputTokens: usage.inputTokens,
          outputTokens: usage.outputTokens,
          totalTokens: usage.totalTokens,
          cost: usage.cost
        }),
        providerMetadata: {
          [context.providerMetadataKey]: {
            model: output.value.model,
            ...output.value.usage === void 0 ? {} : { usage: output.value.usage }
          }
        }
      });
    })
  }
});
const route = make({
  id: ID,
  provider: "openai",
  protocol,
  endpoint: path(PATH, { baseURL: DEFAULT_BASE_URL })
});
const OpenAIDecisions = {
  route
};

export { DEFAULT_BASE_URL, OpenAIDecisions, PATH, protocol, route };
