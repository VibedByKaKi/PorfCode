import { VideoID } from '../../../schema/src/generate.mjs';
import { ID } from '../../../schema/src/session.mjs';
import { Union, Struct, String, optionalKey, Array as ArraySchema, Literal } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Shell = Struct({
  kind: Literal("shell"),
  sessionID: ID,
  shellID: String,
  command: String
});
const Image = Struct({
  kind: Literal("image"),
  sessionID: ID,
  path: String,
  model: String
});
const Video = Struct({
  kind: Literal("video"),
  sessionID: ID,
  path: String
});
const subagent = {
  kind: Literal("subagent"),
  childSessionID: ID,
  agent: String,
  description: String
};
const CodeMode = Struct({ kind: Literal("codemode"), sessionID: ID, jobID: String });
const OutstandingItem = Union([
  Shell,
  Image,
  Video,
  CodeMode,
  Struct({ ...subagent, sessionID: ID })
]);
const RecoverySchema = Union([
  CodeMode,
  Shell,
  Image,
  Struct({ ...Video.fields, videoID: VideoID }),
  Struct({
    ...subagent,
    parentSessionID: ID,
    outstanding: optionalKey(ArraySchema(OutstandingItem))
  })
]);

export { OutstandingItem, RecoverySchema };
