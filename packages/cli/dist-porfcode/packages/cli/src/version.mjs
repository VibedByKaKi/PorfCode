import { getOrElse } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { decodeUnknownOption, fromJsonString, Array as ArraySchema, Struct, String } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const version = "2.4.3-porfcode" ;
const channel = "porfcode" ;
const artifact = "cli-node" ;
const highlights = typeof OPENCODE_RELEASE_HIGHLIGHTS === "string" ? getOrElse(
  decodeUnknownOption(
    fromJsonString(ArraySchema(Struct({ title: String, body: String })))
  )(OPENCODE_RELEASE_HIGHLIGHTS),
  () => []
) : [];
const OPENCODE_LOCAL = channel === "local";

export { artifact as OPENCODE_ARTIFACT, channel as OPENCODE_CHANNEL, highlights as OPENCODE_HIGHLIGHTS, OPENCODE_LOCAL, version as OPENCODE_VERSION };
