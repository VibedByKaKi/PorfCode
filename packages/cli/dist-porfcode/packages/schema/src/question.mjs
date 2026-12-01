import * as Question from "./question.mjs";
import { optional } from './schema.mjs';
import { Struct, Array as ArraySchema, String, Boolean } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Option = Struct({
  label: String.annotate({ description: "Display text (1-5 words, concise)" }),
  description: String.annotate({ description: "Explanation of choice" })
});
const base = {
  question: String.annotate({ description: "Complete question" }),
  header: String.annotate({ description: "Very short label (max 30 chars)" }),
  options: ArraySchema(Option).annotate({ description: "Available choices" }),
  multiple: Boolean.pipe(optional).annotate({ description: "Allow selecting multiple choices" })
};
const Prompt = Struct(base).annotate({ identifier: "Question.Prompt" });
const Answer = ArraySchema(String).annotate({ identifier: "Question.Answer" });

export { Answer, Prompt };
