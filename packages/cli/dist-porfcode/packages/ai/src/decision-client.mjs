import * as DecisionClient from "./decision-client.mjs";
import './schema/ids.mjs';
import './schema/options.mjs';
import './schema/messages.mjs';
import './schema/events.mjs';
import { AIError, InvalidProviderOutputError } from './schema/errors.mjs';
import { fnUntraced } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const make = (execute) => ({
  generate: fnUntraced(function* (request) {
    const route = request.model.route;
    const response = yield* route.generate(request, execute);
    if (answersMatch(request.questions, response.answers))
      return response;
    return yield* new AIError({
      reason: new InvalidProviderOutputError({
        route: route.id,
        message: "Decision answers do not match the requested questions",
        cause: response.answers
      })
    });
  })
});
const answersMatch = (questions, answers) => questions.length === answers.length && questions.every((question, index) => {
  const answer = answers[index];
  if (answer.name !== question.name) return false;
  if (answer.type === "error") return true;
  if (question.type === "predicate") return answer.type === "predicate";
  if (question.type === "choice") {
    if (answer.type !== "choice") return false;
    const values = question.choices.map((choice) => choice.value);
    return values.includes(answer.choice) && sameMembers(
      values,
      answer.probabilities.map((item) => item.value)
    );
  }
  if (answer.type !== "score" || answer.score < 0 || answer.score > question.levels.length - 1) return false;
  return sameMembers(
    question.levels.map((_, level) => level),
    answer.probabilities.map((item) => item.value)
  );
});
const sameMembers = (expected, received) => expected.length === received.length && new Set(received).size === received.length && received.every((item) => expected.includes(item));

export { make };
