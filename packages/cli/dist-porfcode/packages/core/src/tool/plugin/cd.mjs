import * as CdTool from "./cd.mjs";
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
import { FSUtil } from '../../../../util/src/fs-util.mjs';
import '../../../../util/src/process.mjs';
import { typeFollowing } from '../../environment/files.mjs';
import { ID, Service as Service$1 } from '../../environment/environment.mjs';
import { Service } from '../../file-access.mjs';
import { enabled } from '../../flag.mjs';
import { Service as Service$2 } from '../../session.mjs';
import { describe } from '../../session/cwd.mjs';
import { Struct, NullOr, String } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, gen, catchTag, fail, mapError, orDie } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const Input = Struct({
  path: NullOr(String).annotate({
    description: "Target directory: a path in the current working directory's environment (absolute, relative, or ~/…), an explicit computer path (`local:/path`, `gpu:/work/app`, `gpu:~/project`, or `wrk_…:/workspace`), or `null` to reset to the session's default directory."
  })
});
const Output = Struct({
  cwd: NullOr(String),
  environment: NullOr(ID)
});
const Plugin = {
  id: "opencode.tool.cd",
  effect: fn("CdTool.Plugin")(function* (ctx) {
    if (!(yield* enabled("machines"))) return;
    const access = yield* Service;
    const environment = yield* Service$1;
    const sessions = yield* Service$2;
    yield* ctx.tool.transform((editor) => {
      editor.add({
        name: "cd",
        description: [
          "Change this session's working directory. Plain paths resolve in the current working directory's environment; use `local:/path` (or `null` to reset to the session default) to return to the server host, `gpu:/work/app` for a paired computer, or `wrk_…:/workspace` for a sandbox.",
          "Takes effect from the next step (other tool calls in the same step keep the current working directory). Loads the new directory's AGENTS.md automatically; project .opencode/ plugins stay with the session's Location."
        ].join(" "),
        input: Input,
        output: Output,
        options: { codemode: true },
        execute: (input, context) => gen(function* () {
          if (input.path === null) {
            yield* sessions.setCwd({ sessionID: context.sessionID, cwd: void 0 });
            return {
              output: { cwd: null, environment: null },
              content: "Reset working directory to the session default from the next step."
            };
          }
          const trimmed = input.path.trim();
          if (trimmed === "")
            return yield* new ToolFailure({ message: "Working directory path must not be empty." });
          const target = yield* access.resolve({ path: trimmed, kind: "directory" });
          if (target.externalDirectory) {
            const worktrees = target.environment.local ? yield* ctx.worktree.list({ projectID: ctx.location.project.id }) : [];
            if (!worktrees.some((worktree) => FSUtil.contains(worktree.directory, target.absolute)))
              yield* access.authorizeExternal([target], context, { cd: true });
          }
          const type = yield* typeFollowing(target.environment.files, target.absolute).pipe(
            catchTag(
              "Environment.NotFound",
              () => fail(new ToolFailure({ message: `Working directory does not exist: ${trimmed}` }))
            )
          );
          if (type !== "directory")
            return yield* new ToolFailure({ message: `Working directory is not a directory: ${trimmed}` });
          yield* sessions.setCwd({
            sessionID: context.sessionID,
            cwd: { absolute: target.absolute, environment: { id: target.environment.id } }
          });
          const formatted = describe(
            { absolute: target.absolute, environment: target.environment },
            environment.id
          ).path;
          return {
            output: { cwd: formatted, environment: target.environment.id },
            content: `Working directory set to ${formatted} from the next step. Other tool calls in this step still use the previous working directory.`
          };
        }).pipe(
          mapError((error) => {
            if (error instanceof ToolFailure) return error;
            return new ToolFailure({
              message: `Unable to change working directory to ${input.path ?? "default"}`,
              error
            });
          })
        )
      });
    }).pipe(orDie);
  })
};

export { Input, Plugin };
