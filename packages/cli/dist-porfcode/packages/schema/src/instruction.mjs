import * as Instruction from "./instruction.mjs";
import { String, isPattern, brand, annotate, Record, Literal, Union } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Key = String.check(isPattern(/^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._/-]*$/u)).pipe(
  brand("Instruction.Key"),
  annotate({ identifier: "Instruction.Key" })
);
const Hash = String.check(isPattern(/^[a-f0-9]{64}$/u)).pipe(
  brand("Instruction.Hash"),
  annotate({ identifier: "Instruction.Hash" })
);
const Values = Record(Key, Hash);
const Removed = Literal("removed");
const removed = Removed.make("removed");
const Delta = Record(String, Union([Hash, Removed]));

export { Delta, Hash, Key, Removed, Values, removed };
