import * as ConfigModel from "./model.mjs";
import { Ref, ID, VariantID as VariantID$1 } from '../model.mjs';
import { ID as ID$1 } from '../provider.mjs';
import { optional } from '../schema.mjs';
import { Union, decodeTo, String, isPattern, Struct } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { passthrough, transform } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaGetter.mjs';

const ProviderID = ID$1.check(isPattern(/^[^/#]+$/u));
const ModelID = ID.check(isPattern(/^[^#]+$/u));
const VariantID = VariantID$1.check(isPattern(/^[^#]+$/u));
const Explicit = Struct({
  providerID: ProviderID,
  model: ModelID,
  variant: VariantID.pipe(optional)
});
const Short = String.check(isPattern(/^[^/#]+\/[^#]+(?:#[^#]+)?$/u));
const Selection = Union([Short, Explicit]).pipe(
  decodeTo(Explicit, {
    decode: transform((input) => typeof input === "string" ? parse(input) : input),
    encode: passthrough()
  })
).annotate({ identifier: "Config.ModelSelection" });
function parse(input) {
  const ref = Ref.parse(input);
  return {
    providerID: ref.providerID,
    model: ref.id,
    ...ref.variant ? { variant: ref.variant } : {}
  };
}

export { Selection };
