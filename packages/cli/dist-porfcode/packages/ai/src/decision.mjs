import { Service } from './ai.mjs';
import { make, AssetSchema } from './media.mjs';
import { tryRequest } from './media-model.mjs';
import { ProviderID, ModelID } from './schema/ids.mjs';
import { ProviderMetadata, ProviderOptions } from './schema/options.mjs';
import './schema/messages.mjs';
import './schema/events.mjs';
import './schema/errors.mjs';
import { flatMap } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Class, optional, Literals, declare, Array as ArraySchema, Number, Union, toTaggedUnion, Struct, String, Literal, Int, isBetween, Boolean, Json, refine, decodeUnknownSync } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const DecisionTextPart = Struct({ type: Literal("text"), text: String });
const DecisionJsonPart = Struct({ type: Literal("json"), value: Json });
const DecisionMediaPart = Struct({
  type: Literal("media"),
  media: AssetSchema,
  filename: optional(String)
});
const DecisionPart = Union([DecisionTextPart, DecisionJsonPart, DecisionMediaPart]).pipe(
  toTaggedUnion("type")
);
const ChoiceValue = Union([String, Boolean]);
const PredicateQuestion = Struct({
  name: String,
  type: Literal("predicate"),
  instructions: String,
  /** What counts as true and as false, for statements the instructions alone leave ambiguous. */
  criteria: optional(
    Struct({ true: optional(String), false: optional(String) })
  )
});
const ChoiceQuestion = Struct({
  name: String,
  type: Literal("choice"),
  instructions: String,
  choices: ArraySchema(Struct({ value: ChoiceValue, description: optional(String) }))
});
const ScoreQuestion = Struct({
  name: String,
  type: Literal("score"),
  instructions: String,
  levels: ArraySchema(Struct({ label: String, description: optional(String) }))
});
const DecisionQuestion = Union([PredicateQuestion, ChoiceQuestion, ScoreQuestion]).pipe(
  toTaggedUnion("type")
);
const DecisionQuestionList = ArraySchema(DecisionQuestion).pipe(
  refine((x) => x.length > 0, { message: "Decision questions must not be empty" }),
  refine((x) => new Set(x.map((question) => question.name)).size === x.length, {
    message: "Decision question names must be unique"
  })
);
const Probability = Number.check(isBetween({ minimum: 0, maximum: 1 }));
const PredicateAnswer = Struct({
  name: String,
  type: Literal("predicate"),
  probability: Probability
});
const ChoiceAnswer = Struct({
  name: String,
  type: Literal("choice"),
  choice: ChoiceValue,
  probabilities: ArraySchema(Struct({ value: ChoiceValue, probability: Probability })),
  confidence: Probability
});
const ScoreAnswer = Struct({
  name: String,
  type: Literal("score"),
  score: Number,
  probabilities: ArraySchema(Struct({ value: Int, label: String, probability: Probability })),
  confidence: Probability
});
const ErrorReason = Union([Literal("refusal"), String]);
const ErrorAnswer = Struct({
  name: String,
  type: Literal("error"),
  reason: ErrorReason,
  message: optional(String)
});
const DecisionAnswer = Union([PredicateAnswer, ChoiceAnswer, ScoreAnswer, ErrorAnswer]).pipe(
  toTaggedUnion("type")
);
class DecisionModelCompatibility extends Class("Decision.ModelCompatibility")(
  {
    /**
     * Where a System One host reads media, from models.dev `[api.systemone] compatibility.media_input`, named after
     * where the media goes in the body: `assets` (TypeSafe's assets map, referenced from the state), `state` (items
     * inside a state list) or `root` (one top-level list per kind: `images`, `audio`, `videos`).
     */
    mediaInput: optional(Literals(["assets", "state", "root"]))
  }
) {
}
((DecisionModelCompatibility2) => {
  DecisionModelCompatibility2.make = (input) => input instanceof DecisionModelCompatibility2 ? input : new DecisionModelCompatibility2(input);
})(DecisionModelCompatibility || (DecisionModelCompatibility = {}));
class DecisionModel {
  id;
  provider;
  route;
  /** Deployment `http` settings, below each request's own. */
  transport;
  compatibility;
  /** Defaults under each request's `providerOptions`, such as options a provider package reads from its settings. */
  providerOptions;
  constructor(input) {
    this.id = input.id;
    this.provider = input.provider;
    this.route = input.route;
    this.transport = input.transport;
    this.compatibility = input.compatibility;
    this.providerOptions = input.providerOptions;
  }
  static make(input) {
    return new DecisionModel({
      ...input,
      id: ModelID.make(input.id),
      provider: ProviderID.make(input.provider)
    });
  }
}
const DecisionModelSchema = declare((value) => value instanceof DecisionModel, {
  expected: "Decision.Model"
});
const DecisionRequestSchema = Struct({
  model: DecisionModelSchema,
  input: ArraySchema(DecisionPart),
  questions: DecisionQuestionList,
  providerOptions: optional(ProviderOptions)
});
class DecisionUsage extends Class("Decision.Usage")({
  inputTokens: optional(Number),
  outputTokens: optional(Number),
  totalTokens: optional(Number),
  /** USD the host says it charged for this request. */
  cost: optional(Number)
}) {
}
class DecisionResponse extends Class("Decision.Response")({
  answers: ArraySchema(DecisionAnswer),
  usage: optional(DecisionUsage),
  providerMetadata: optional(ProviderMetadata)
}) {
}
const request = (input) => ({
  ...input,
  input: isParts(input.input) ? input.input.map(decisionPart) : [{ type: "json", value: input.input }]
});
const validate = decodeUnknownSync(DecisionRequestSchema);
const isParts = (input) => Array.isArray(input);
const decisionPart = (part) => {
  if (part.type !== "media") return part;
  const { mediaType, ...rest } = part;
  return { ...rest, media: make(part.media, mediaType) };
};
function generate(input) {
  return tryRequest(() => {
    const normalized = request(input);
    validate(normalized);
    return normalized;
  }).pipe(flatMap((request2) => Service.use((ai) => ai.decision.generate(request2))));
}
const Decision = {
  request,
  generate
};

export { ChoiceAnswer, ChoiceQuestion, ChoiceValue, Decision, DecisionAnswer, DecisionJsonPart, DecisionMediaPart, DecisionModel, DecisionModelCompatibility, DecisionModelSchema, DecisionPart, DecisionQuestion, DecisionResponse, DecisionTextPart, DecisionUsage, ErrorAnswer, ErrorReason, PredicateAnswer, PredicateQuestion, ScoreAnswer, ScoreQuestion, generate, request };
