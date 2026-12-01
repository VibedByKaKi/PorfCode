import * as Tool from "./tool.mjs";
import { optionalKey, String, Union, Struct, Literal, Literals, brand, TaggedError, optional, Record, Unknown, Defect, toTaggedUnion } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const field = optionalKey(String);
const Freeform = Union([
  Struct({ type: Literal("text"), field }),
  Struct({ type: Literal("regex"), pattern: String, field }),
  Struct({ type: Literal("lark"), grammar: String, field })
]).annotate({ identifier: "Tool.Freeform" });
const FreeformFormat = Literals(Freeform.members.map((member) => member.fields.type.literal)).annotate({
  identifier: "Tool.FreeformFormat"
});
const CallID = String.pipe(brand("Tool.CallID"));
class Error extends TaggedError()("Tool.Error", {
  message: String,
  error: optional(Defect()),
  metadata: optional(Record(String, Unknown))
}) {
}
const TextContent = Struct({
  type: Literal("text"),
  text: String
}).annotate({ identifier: "Tool.TextContent" });
const FileContent = Struct({
  type: Literal("file"),
  uri: String,
  mime: String,
  name: optional(String)
}).annotate({ identifier: "Tool.FileContent" });
const Content = Union([TextContent, FileContent]).pipe(toTaggedUnion("type")).annotate({ identifier: "Tool.Content" });

export { CallID, Content, Error, FileContent, Freeform, FreeformFormat, TextContent };
