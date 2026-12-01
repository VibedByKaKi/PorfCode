import * as PromptInput from "./prompt-input.mjs";
import { AgentAttachment, PromptMention, FileSource } from './prompt.mjs';
import { optional } from './schema.mjs';
import { ID } from './skill.mjs';
import { Struct, String, Array as ArraySchema } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const FileAttachment = Struct({
  uri: String.annotate({
    description: "A file: URL on the server (a file, a directory, or ?start=N&end=M for lines of a text file), a data: URL, or a media: ref from a message. Up to 20 MB."
  }),
  // Source metadata does not require reopening the original file.
  source: FileSource.pipe(optional),
  name: String.pipe(optional),
  description: String.pipe(optional),
  mention: PromptMention.pipe(optional)
}).annotate({ identifier: "PromptInput.FileAttachment" });
const SkillAttachment = Struct({
  id: ID,
  mention: PromptMention.pipe(optional)
}).annotate({ identifier: "PromptInput.SkillAttachment" });
const Prompt = Struct({
  text: String,
  files: ArraySchema(FileAttachment).pipe(optional),
  agents: ArraySchema(AgentAttachment).pipe(optional),
  skills: ArraySchema(SkillAttachment).pipe(optional)
}).annotate({ identifier: "PromptInput" });

export { FileAttachment, Prompt, SkillAttachment };
