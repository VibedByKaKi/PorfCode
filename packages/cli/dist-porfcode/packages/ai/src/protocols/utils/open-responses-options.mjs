import * as OpenResponsesOptions from "./open-responses-options.mjs";
import '../../schema/ids.mjs';
import { ReasoningEffort } from '../../schema/options.mjs';
export { ReasoningEfforts } from '../../schema/options.mjs';
import '../../schema/messages.mjs';
import '../../schema/events.mjs';
import '../../schema/errors.mjs';
import { knownString, lenient } from '../shared.mjs';
import { decodeUnknownSync, Literals, Struct, Boolean, Int, Array as ArraySchema, isBetween, String, Record, optional } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const TextVerbosity = knownString();
const ServiceTier = knownString();
const Truncations = ["auto", "disabled"];
const TextVerbositySchema = TextVerbosity;
const ResponseIncludableSchema = knownString();
const ServiceTierSchema = ServiceTier;
const TruncationSchema = Literals(Truncations);
const AllowedTools = Struct({
  toolNames: ArraySchema(String),
  mode: optional(Literals(["auto", "none", "required"]))
});
const StreamOptions = Struct({
  includeObfuscation: optional(Boolean)
});
const Options = Struct({
  store: lenient(Boolean),
  metadata: lenient(Record(String, String)),
  safetyIdentifier: lenient(String),
  streamOptions: lenient(StreamOptions),
  topLogprobs: lenient(Int.check(isBetween({ minimum: 0, maximum: 20 }))),
  reasoningEffort: lenient(ReasoningEffort),
  reasoningSummary: lenient(Literals(["auto", "concise", "detailed"])),
  include: lenient(ArraySchema(ResponseIncludableSchema)),
  textVerbosity: lenient(TextVerbositySchema),
  serviceTier: lenient(ServiceTierSchema),
  truncation: lenient(TruncationSchema),
  allowedTools: lenient(AllowedTools),
  maxToolCalls: lenient(Int),
  parallelToolCalls: lenient(Boolean)
});
const decodeOptions = decodeUnknownSync(Options);
const resolve = (request) => {
  const input = decodeOptions(request.providerOptions ?? {});
  return {
    ...input,
    include: input.include?.length ? input.include : void 0,
    allowedTools: input.allowedTools && input.allowedTools.toolNames.length > 0 ? { ...input.allowedTools, mode: input.allowedTools.mode ?? "auto" } : void 0
  };
};

export { AllowedTools, Options, ReasoningEffort, ResponseIncludableSchema, ServiceTier, ServiceTierSchema, StreamOptions, TextVerbosity, TextVerbositySchema, TruncationSchema, Truncations, resolve };
