import * as FileDiff from "./file-diff.mjs";
import { optional, NonNegativeInt } from './schema.mjs';
import { Struct, Literal, Literals, String, Finite } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Info = Struct({
  file: String,
  patch: String,
  additions: NonNegativeInt,
  deletions: NonNegativeInt,
  status: Literals(["added", "deleted", "modified"]),
  /** Marks the entry a folder listing adds for itself when it stopped before showing or checking every entry. */
  more: Literal(true).pipe(optional)
}).annotate({ identifier: "FileDiff.Info" });
const LegacyInfo = Struct({
  file: String.pipe(optional),
  patch: String.pipe(optional),
  additions: Finite,
  deletions: Finite,
  status: Literals(["added", "deleted", "modified"]).pipe(optional)
}).annotate({ identifier: "FileDiff.LegacyInfo" });

export { Info, LegacyInfo };
