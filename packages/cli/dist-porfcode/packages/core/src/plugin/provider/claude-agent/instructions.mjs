import * as ClaudeInstructions from "./instructions.mjs";
import { AGENT_OPTION, INSTRUCTIONS_OPTION } from './language-model/system-prompt.mjs';
import { ID } from './provider.mjs';
import { Struct, Array as ArraySchema, String, decodeUnknownOption } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, forEach, gen, orDie } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isNone } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const KINDS = ["context", "generate", "compaction"];
const InstructionsMetadata = Struct({
  experimental: Struct({
    instructions: ArraySchema(Struct({ key: String, text: String }))
  })
});
const SUPPLIED_BY_CLAUDE = /* @__PURE__ */ new Set(["core/date", "core/environment"]);
const register = fn("ClaudeInstructions.register")(function* (ctx) {
  yield* forEach(
    KINDS,
    (kind) => ctx.session.hook(
      kind,
      (event) => gen(function* () {
        const agent = yield* ctx.agent.get({ agentID: event.agent }).pipe(orDie);
        event.options[AGENT_OPTION] = agent.data.system ?? "";
        event.options[INSTRUCTIONS_OPTION] = instructions(event.system);
      }),
      { providerID: ID }
    ),
    { discard: true }
  );
});
function instructions(system) {
  const texts = [];
  for (const part of system.slice(1)) {
    const metadata = decodeUnknownOption(InstructionsMetadata)(part.metadata);
    if (isNone(metadata)) {
      texts.push(part.text);
      continue;
    }
    for (const source of metadata.value.experimental.instructions) {
      if (SUPPLIED_BY_CLAUDE.has(source.key)) continue;
      texts.push(source.text);
    }
  }
  return texts.join("\n\n");
}

export { register };
