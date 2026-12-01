import { optional, statics } from './schema.mjs';
import { Name, ID } from './skill.mjs';
import { Struct, Union, Literal, toTaggedUnion, String, makeFilter, isPattern, Int, Array as ArraySchema, toEquivalence, Finite } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const PromptMention = Struct({
  start: Finite,
  end: Finite,
  text: String
}).annotate({ identifier: "Prompt.Mention" });
const FileSource = Union([
  Struct({ type: Literal("inline") }),
  Struct({ type: Literal("uri"), uri: String })
]).pipe(toTaggedUnion("type")).annotate({ identifier: "Prompt.FileSource" });
const Base64 = String.check(
  makeFilter(
    (value) => value.length % 4 === 0 && /^[A-Za-z0-9+/]*={0,2}$/u.test(value),
    isPattern(/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u).annotations
  )
).annotate({ identifier: "Prompt.Base64" });
const FileAttachment = Struct({
  data: Base64,
  mime: String,
  source: FileSource,
  name: String.pipe(optional),
  description: String.pipe(optional),
  mention: PromptMention.pipe(optional)
}).annotate({ identifier: "Prompt.FileAttachment" }).pipe(
  statics((schema) => ({
    create: (input) => schema.make({
      data: input.data,
      mime: input.mime,
      source: input.source,
      name: input.name,
      description: input.description,
      mention: input.mention
    })
  }))
);
const MediaRef = String.check(isPattern(/^media:[0-9a-f]{64}$/)).annotate({
  identifier: "Prompt.MediaRef"
});
const { data: _, ...fileAttachmentFields } = FileAttachment.fields;
const MediaFileAttachment = Struct({
  ...fileAttachmentFields,
  uri: MediaRef,
  bytes: Int.pipe(optional),
  width: Int.pipe(optional),
  height: Int.pipe(optional)
}).annotate({ identifier: "Prompt.MediaFileAttachment" });
const Attachment = Union([FileAttachment, MediaFileAttachment]).annotate({
  identifier: "Prompt.Attachment"
});
const AgentAttachment = Struct({
  name: String,
  mention: PromptMention.pipe(optional)
}).annotate({
  identifier: "Prompt.AgentAttachment",
  description: "An agent @-mentioned in the prompt, such as @explore, to suggest the model use it. Only the @name in text reaches the model; this records which agent it names and doesn't change the session's own agent."
});
const SkillAttachment = Struct({
  id: ID,
  name: Name,
  text: String.pipe(optional),
  mention: PromptMention.pipe(optional)
}).annotate({ identifier: "Prompt.SkillAttachment" });
const Prompt = Struct({
  text: String,
  files: ArraySchema(FileAttachment).pipe(optional),
  agents: ArraySchema(AgentAttachment).pipe(optional),
  skills: ArraySchema(SkillAttachment).pipe(optional)
}).annotate({ identifier: "Prompt" }).pipe(
  statics((schema) => ({
    equivalence: toEquivalence(schema),
    fromUserMessage: (input) => schema.make({
      text: input.text,
      ...input.files === void 0 ? {} : { files: input.files },
      ...input.agents === void 0 ? {} : { agents: input.agents },
      ...input.skills === void 0 ? {} : { skills: input.skills }
    })
  }))
);

export { AgentAttachment, Attachment, Base64, FileAttachment, FileSource, MediaFileAttachment, MediaRef, Prompt, PromptMention, SkillAttachment };
