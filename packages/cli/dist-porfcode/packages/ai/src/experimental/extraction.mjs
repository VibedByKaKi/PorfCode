import { MediaModel } from '../media-model.mjs';
import '../route/executor.mjs';
import '../schema/ids.mjs';
import { ProviderMetadata, ProviderOptions } from '../schema/options.mjs';
import '../schema/messages.mjs';
import { Usage } from '../schema/events.mjs';
import '../schema/errors.mjs';
import { Struct, Array as ArraySchema, optional, Number, NullOr, Union, String, encodeKeys, Class, Record, Unknown, Tuple, Int, StructWithRest, refine, declare, decodeUnknownSync } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Span = Tuple([Int, Int]);
const NumberOrDate = Union([Number, String]);
const valueAnswer = (value) => Struct({
  value: NullOr(value),
  guess: optional(value),
  nullProbability: optional(Number),
  confidence: optional(Number),
  span: optional(Span)
}).pipe(encodeKeys({ nullProbability: "p_null" }));
const StringAnswer = valueAnswer(String);
const NumberAnswer = valueAnswer(Number);
const EstimateAnswer = Struct({
  value: NumberOrDate,
  mean: optional(NumberOrDate),
  median: NumberOrDate,
  p10: NumberOrDate,
  p90: NumberOrDate,
  belowProbability: optional(Number),
  aboveProbability: optional(Number),
  quantiles: optional(ArraySchema(NumberOrDate))
}).pipe(encodeKeys({ belowProbability: "p_below", aboveProbability: "p_above" }));
const ExtractionAnswers = {
  text: StringAnswer,
  number: NumberAnswer,
  date: StringAnswer,
  time: StringAnswer,
  datetime: StringAnswer,
  duration: NumberAnswer,
  list: Struct({
    value: NullOr(ArraySchema(Union([String, Number]))),
    spans: optional(ArraySchema(Span)),
    confidence: optional(Number)
  }),
  estimate: EstimateAnswer,
  /** One estimate per step of the series. */
  forecast: Struct({ value: ArraySchema(NumberOrDate), steps: ArraySchema(EstimateAnswer) })
};
const ExtractionFieldSchema = StructWithRest(
  Struct({
    type: String,
    instructions: optional(String),
    /** Probability of null above which the value is null; the host's default is 0.5. */
    nullThreshold: optional(Number)
  }),
  [Record(String, Unknown)]
);
class ExtractionModel extends MediaModel {
}
const ExtractionRequestSchema = Struct({
  model: declare((value) => value instanceof ExtractionModel, {
    expected: "Extraction.Model"
  }),
  input: String,
  fields: Record(String, ExtractionFieldSchema).pipe(
    refine((x) => Object.keys(x).length > 0, { message: "Extraction fields must not be empty" })
  ),
  referenceDate: optional(String),
  providerOptions: optional(ProviderOptions)
});
class ExtractionResponse extends Class("Extraction.Response")({
  answers: Record(String, Record(String, Unknown)),
  usage: optional(Usage),
  providerMetadata: optional(ProviderMetadata)
}) {
}
decodeUnknownSync(ExtractionRequestSchema);

export { ExtractionAnswers, ExtractionModel, ExtractionResponse };
