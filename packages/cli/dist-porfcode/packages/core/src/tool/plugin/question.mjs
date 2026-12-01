import * as QuestionTool from "./question.mjs";
import '../../../../ai/src/decision.mjs';
import '../../../../ai/src/embedding.mjs';
import '../../../../ai/src/image.mjs';
import '../../../../ai/src/route/media.mjs';
import '../../../../ai/src/schema/ids.mjs';
import '../../../../ai/src/schema/options.mjs';
import '../../../../ai/src/schema/messages.mjs';
import '../../../../ai/src/schema/events.mjs';
import { ToolFailure } from '../../../../ai/src/schema/errors.mjs';
import '../../../../ai/src/route/client.mjs';
import '../../../../ai/src/utils/json.mjs';
import '../../../../ai/src/protocols/shared.mjs';
import '../../../../ai/src/speech.mjs';
import '../../../../ai/src/transcription.mjs';
import '../../../../ai/src/video.mjs';
import '../../../../ai/src/ai.mjs';
import '../../../../ai/src/route/executor.mjs';
import '../../../../ai/src/media.mjs';
import '../../../../ai/src/generation.mjs';
import '../../../../ai/src/provider-error.mjs';
import { Service } from '../../form.mjs';
import { Service as Service$1, invocation } from '../../permission.mjs';
import { Prompt, Answer } from '../../../../schema/src/question.mjs';
import { TaggedError, Struct, Array as ArraySchema, isNonEmpty } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, mapError, andThen, orDie, flatMap, fail, die, succeed } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const name = "question";
const description = `Use this tool when you need to ask the user questions during execution. This allows you to:
1. Gather user preferences or requirements
2. Clarify ambiguous instructions
3. Get decisions on implementation choices as you work
4. Offer choices to the user about what direction to take.

Usage notes:
- A "Type your own answer" option is added automatically; don't include a separate option for free form answers
- Set \`multiple: true\` to allow selecting more than one option
- If you recommend a specific option, make that the first option in the list and add "(Recommended)" at the end of the label`;
const Input = Struct({
  questions: ArraySchema(Prompt).check(isNonEmpty()).annotate({ description: "Questions to ask" })
});
const Output = Struct({
  answers: ArraySchema(Answer)
});
class CancelledError extends TaggedError()("QuestionTool.CancelledError", {}) {
  get message() {
    return "The user dismissed this question";
  }
}
const toModelContent = (questions, answers) => {
  const formatted = questions.map(
    (question, index) => `"${question.question}"="${answers[index]?.length ? answers[index].join(", ") : "Unanswered"}"`
  ).join(", ");
  return `User has answered your questions: ${formatted}. You can now continue with the user's answers in mind.`;
};
const Plugin = {
  id: "opencode.tool.question",
  effect: fn("QuestionTool.Plugin")(function* (ctx) {
    const forms = yield* Service;
    const permission = yield* Service$1;
    yield* ctx.tool.transform(
      (editor) => editor.add({
        name,
        options: { codemode: false },
        description,
        input: Input,
        output: Output,
        execute: (input, context) => permission.assert({
          action: "question",
          resources: ["*"],
          ...invocation(context)
        }).pipe(
          mapError((error) => new ToolFailure({ message: "Permission denied: question", error })),
          andThen(
            forms.ask({
              sessionID: context.sessionID,
              title: "Questions",
              metadata: {
                kind: "question",
                tool: { messageID: context.messageID, id: context.id }
              },
              fields: [
                toField(input.questions[0], 0),
                ...input.questions.slice(1).map((question, index) => toField(question, index + 1))
              ]
            }).pipe(orDie)
          ),
          flatMap((state) => {
            if (state.status === "cancelled" && state.message !== void 0)
              return fail(new ToolFailure({ message: state.message }));
            if (state.status === "cancelled") return die(new CancelledError());
            const output = {
              answers: input.questions.map((_, index) => {
                const value = state.answer[`q${index}`];
                if (value === void 0) return [];
                if (Array.isArray(value)) return Array.from(value);
                return [String(value)];
              })
            };
            return succeed({
              output,
              content: toModelContent(input.questions, output.answers),
              metadata: { answers: output.answers }
            });
          })
        )
      })
    ).pipe(orDie);
  })
};
function toField(question, index) {
  return {
    key: `q${index}`,
    title: question.header,
    description: question.question,
    type: question.multiple === true ? "multiselect" : "string",
    options: question.options.map((option) => ({
      value: option.label,
      label: option.label,
      description: option.description
    })),
    custom: true
  };
}

export { CancelledError, Input, Output, Plugin, description, name, toModelContent };
