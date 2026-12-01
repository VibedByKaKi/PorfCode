import * as OpenCodeTools from "./opencode.mjs";
import '../../../../ai/src/decision.mjs';
import '../../../../ai/src/embedding.mjs';
import '../../../../ai/src/image.mjs';
import '../../../../ai/src/route/media.mjs';
import '../../../../ai/src/schema/ids.mjs';
import '../../../../ai/src/schema/options.mjs';
import { SystemPart } from '../../../../ai/src/schema/messages.mjs';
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
import { Info, VariantID } from '../../../../schema/src/model.mjs';
import { AbsolutePath } from '../../../../schema/src/schema.mjs';
import { ID } from '../../../../schema/src/session.mjs';
import { FSUtil } from '../../../../util/src/fs-util.mjs';
import { toolFailure } from '../runtime.mjs';
import '../../../../util/src/process.mjs';
import '../../environment/files.mjs';
import { Service as Service$2 } from '../../environment/environment.mjs';
import { Service, resolvePath, always } from '../../file-access.mjs';
import { WorktreeError } from '../../git.mjs';
import { Service as Service$1, invocation } from '../../permission.mjs';
import { Info as Info$1, List, InvalidDirectoryError, StrategyUnavailableError } from '../../worktree.mjs';
import { Struct, String, isMinLength, optionalKey, Trim, isNonEmpty, Boolean as Boolean$1, Int, isGreaterThanOrEqualTo, isBetween, Literals, Array as ArraySchema, NullOr } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, fail, as, mapError, gen, map, orDie, sync } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { DirectoryUnavailableError } from '../../worktree/directory.mjs';
import { OperationError } from '../../../../schema/src/worktree.mjs';

const RenameInput = Struct({
  sessionID: optionalKey(ID).annotate({ description: "Omit to rename the current session." }),
  title: String.check(isMinLength(1)).annotate({ description: "New session title." })
});
const RenameOutput = Struct({ sessionID: ID, title: String });
const MoveInput = Struct({
  sessionID: optionalKey(ID).annotate({ description: "Omit to move the current session." }),
  directory: AbsolutePath.check(isMinLength(1)).annotate({
    description: "Destination directory, relative to the target session's directory or absolute. Supports ~."
  })
});
const MoveOutput = Struct({ sessionID: ID, directory: AbsolutePath });
const WorktreeCreateInput = Struct({
  name: Trim.check(isNonEmpty()).annotate({ description: "Worktree name." })
});
const WorktreeRemoveInput = Struct({
  directory: AbsolutePath.check(isMinLength(1)).annotate({
    description: "Absolute path of the worktree to remove."
  }),
  force: optionalKey(Boolean$1).annotate({
    description: "Discard modified and untracked files. Only set this when the user has confirmed forced removal."
  })
});
const WorktreeRemoveOutput = Struct({ directory: AbsolutePath, removed: Boolean$1 });
const ModelsInput = Struct({
  query: optionalKey(String).annotate({
    description: "Text to search for in model names and IDs."
  }),
  provider: optionalKey(String).annotate({
    description: "Provider ID or name to filter by. Try your own provider first."
  }),
  type: optionalKey(Literals(["chat", "image", "video"])).annotate({
    description: [
      'Which kind of model to list. Defaults to "chat".',
      '"chat": a language model (LLM). Powers sessions, agents and subagents, and can call tools.',
      `"image": generates or edits images from a prompt. It can't chat or call tools.`,
      `"video": generates videos from a prompt. It can't chat or call tools.`
    ].join("\n")
  }),
  all: optionalKey(Boolean$1).annotate({
    description: "Include older versions of each model family. By default only the newest version is listed."
  }),
  limit: optionalKey(Int.check(isBetween({ minimum: 1, maximum: 100 }))).annotate({
    description: "Maximum number of models to return. Defaults to 20."
  }),
  offset: optionalKey(Int.check(isGreaterThanOrEqualTo(0))).annotate({
    description: "Number of models to skip, for paging through results."
  })
});
const ModelEntry = Struct({
  id: String.annotate({ description: "providerID/modelID" }),
  name: String,
  released: Info.fields.time.fields.released.annotate({
    description: "Release date as a Unix timestamp in milliseconds, or 0 when unknown."
  }),
  variants: ArraySchema(VariantID),
  cost: Info.fields.cost.annotate({ description: "Pricing in USD per million tokens." }),
  status: Info.fields.status
});
const ModelsOutput = Struct({
  total: Int.annotate({ description: "Number of matching models across all pages." }),
  next: NullOr(Int).annotate({ description: "Offset of the next page, or null on the last page." }),
  providers: ArraySchema(
    Struct({
      id: String,
      name: String,
      models: ArraySchema(ModelEntry).annotate({ description: "Newest first." })
    })
  ).annotate({ description: "Matching models grouped by provider. Your own provider comes first." })
});
const Plugin = {
  id: "opencode.tools",
  effect: fn("OpenCodeTools.Plugin")(function* (ctx) {
    const access = yield* Service;
    const permission = yield* Service$1;
    const environment = yield* Service$2;
    const hook = (event) => sync(() => {
      if (!environment.local) return;
      const text = "execute" in event.tools ? "When you create a worktree outside the current working directory and intend to use it as your primary working directory, consider using `execute` to call `tools.opencode.session.move` and make the worktree the session's working directory." : "opencode_session_move" in event.tools ? "When you create a worktree outside the current working directory and intend to use it as your primary working directory, consider calling `opencode_session_move` to make the worktree the session's working directory." : void 0;
      if (text) event.system.push(SystemPart.make(text));
    });
    yield* ctx.session.hook("context", hook);
    yield* ctx.session.hook("compaction", hook);
    yield* ctx.session.hook("generate", hook);
    yield* ctx.tool.transform((draft) => {
      draft.namespace({
        name: "opencode",
        description: "Tools for managing OpenCode itself, such as working with sessions and worktrees, searching the available models, and reading MCP resources."
      });
      draft.add({
        name: "rename",
        description: "Rename a session, or omit sessionID to rename the current session. Use a short, specific title that summarizes the work being done.",
        input: RenameInput,
        output: RenameOutput,
        options: { namespace: "opencode.session", codemode: true },
        execute: (input, context) => {
          const sessionID = input.sessionID ?? context.sessionID;
          const title = input.title.trim();
          if (!title) return fail(new ToolFailure({ message: "Session title must not be empty" }));
          return ctx.session.update({ sessionID, title }).pipe(
            as({
              output: { sessionID, title },
              content: `Renamed session ${sessionID} to ${title}.`
            }),
            mapError((error) => new ToolFailure({ message: `Unable to rename session ${sessionID}`, error }))
          );
        }
      });
      if (environment.local) {
        draft.add({
          name: "move",
          description: "Move a session to another directory, or omit sessionID to move the current session. The current session moves at the next safe boundary; do not run destination-dependent tools in the same execute call.",
          input: MoveInput,
          output: MoveOutput,
          options: { namespace: "opencode.session", codemode: { pinned: true } },
          execute: (input, context) => gen(function* () {
            const sessionID = input.sessionID ?? context.sessionID;
            const session = yield* ctx.session.get({ sessionID });
            if (session.location.workspaceID !== void 0)
              return yield* new ToolFailure({
                message: `Unable to move session ${sessionID}: a session in a workspace environment cannot change directories.`
              });
            const directory = AbsolutePath.make(
              resolvePath(session.location.directory, input.directory.trim())
            );
            const target = yield* access.resolve({ path: directory, kind: "directory" });
            const worktrees = target.externalDirectory ? yield* ctx.worktree.list({ projectID: ctx.location.project.id }) : [];
            if (!worktrees.some((worktree) => FSUtil.contains(worktree.directory, directory)))
              yield* access.authorizeExternal([target], context);
            yield* ctx.session.move({
              sessionID,
              directory,
              delivery: "steer"
            });
            return {
              output: { sessionID, directory },
              content: `Moved session ${sessionID} to ${directory}.`
            };
          }).pipe(mapError(toolFailure(`Unable to move session to ${input.directory}`)))
        });
        draft.add({
          name: "worktree_create",
          description: "Create a named worktree. Returns its directory.",
          input: WorktreeCreateInput,
          output: Info$1,
          options: { namespace: "opencode", codemode: { pinned: true } },
          execute: (input) => ctx.worktree.create({ projectID: ctx.location.project.id, name: input.name }).pipe(
            map((output) => ({ output, content: `Created worktree in ${output.directory}.` })),
            mapError(
              (error) => new ToolFailure({ message: `Unable to create worktree ${input.name}`, error })
            )
          )
        });
        draft.add({
          name: "worktree_list",
          description: "List a repository's worktrees.",
          input: Struct({}),
          output: Struct({ worktrees: List }),
          options: { namespace: "opencode", codemode: { pinned: true } },
          execute: () => ctx.worktree.list({ projectID: ctx.location.project.id }).pipe(
            map((worktrees) => ({ output: { worktrees } })),
            mapError((error) => new ToolFailure({ message: "Unable to list worktrees", error }))
          )
        });
        draft.add({
          name: "worktree_remove",
          description: "Remove a worktree. The repository location selects configuration; directory identifies the worktree to remove.",
          input: WorktreeRemoveInput,
          output: WorktreeRemoveOutput,
          options: { namespace: "opencode", codemode: { pinned: true }, permission: "edit" },
          execute: (input, context) => gen(function* () {
            const target = yield* access.resolve({ path: input.directory, kind: "directory" });
            yield* permission.assert({
              action: "edit",
              resources: [target.resource],
              save: [always(target)],
              ...invocation(context)
            });
            yield* ctx.worktree.remove({
              projectID: ctx.location.project.id,
              directory: target.absolute,
              force: input.force ?? false
            }).pipe(mapError((error) => new ToolFailure({ message: removeFailure(target.absolute, error) })));
            return {
              output: { directory: target.absolute, removed: true },
              content: `Removed worktree ${target.absolute}.`
            };
          }).pipe(mapError(toolFailure(`Unable to remove worktree ${input.directory}`)))
        });
      }
      draft.add({
        name: "models",
        description: "Search the models available to use. Use this to turn a model name the user mentions into an exact reference for a tool that takes a model. Check your own provider first. Prefer the standard offering unless the user explicitly requests another tier. Use the listed pricing to compare costs when available; missing pricing does not mean free.",
        input: ModelsInput,
        output: ModelsOutput,
        options: { namespace: "opencode", codemode: true },
        execute: (input, context) => gen(function* () {
          const offset = input.offset ?? 0;
          const limit = input.limit ?? 20;
          const own = (yield* ctx.session.get({ sessionID: context.sessionID })).model?.providerID;
          const terms = input.query?.toLowerCase().split(/\s+/).filter(Boolean) ?? [];
          const names = new Map((yield* ctx.provider.list()).data.map((provider2) => [provider2.id, provider2.name]));
          const provider = input.provider?.toLowerCase();
          const matching = (yield* ctx.model.list({ types: [input.type ?? "chat"] })).data.filter(
            (model) => provider === void 0 || model.providerID.toLowerCase() === provider || names.get(model.providerID)?.toLowerCase() === provider
          ).filter((model) => {
            const text = `${model.providerID}/${model.id} ${model.name}`.toLowerCase();
            return terms.every((term) => text.includes(term));
          }).toSorted(
            (left, right) => Number(right.providerID === own) - Number(left.providerID === own) || left.providerID.localeCompare(right.providerID) || right.time.released - left.time.released
          ).filter((model, _, sorted) => {
            if (input.all || terms.length > 0 || model.family === void 0) return true;
            const newest = sorted.find(
              (other) => other.providerID === model.providerID && other.family === model.family
            );
            return newest?.time.released === model.time.released;
          });
          const page = matching.slice(offset, offset + limit);
          const providers = Array.from(new Set(page.map((model) => model.providerID))).map((id) => ({
            id,
            name: names.get(id) ?? id,
            models: page.filter((model) => model.providerID === id).map((model) => ({
              id: `${model.providerID}/${model.id}`,
              name: model.name,
              released: model.time.released,
              variants: model.variants.map((variant) => variant.id),
              cost: model.cost,
              status: model.status
            }))
          }));
          return {
            output: {
              providers,
              total: matching.length,
              next: offset + limit < matching.length ? offset + limit : null
            }
          };
        }).pipe(mapError((error) => new ToolFailure({ message: "Unable to list models", error })))
      });
    }).pipe(orDie);
  })
};
function removeFailure(directory, error) {
  if (error instanceof DirectoryUnavailableError)
    return `Unable to remove worktree ${directory}: the directory does not exist or is not a directory.`;
  if (error instanceof InvalidDirectoryError)
    return `Unable to remove ${directory}: it is not a worktree of this project. Use worktree_list to see the project's worktrees.`;
  if (error instanceof StrategyUnavailableError)
    return `Unable to remove worktree ${directory}: its worktree strategy ${error.strategy} is not available.`;
  if ((error instanceof WorktreeError || error instanceof OperationError) && error.forceRequired)
    return `Unable to remove worktree ${directory}: it has modified or untracked files.`;
  return `Unable to remove worktree ${directory}.`;
}

export { ModelsInput, MoveInput, Plugin, RenameInput, WorktreeCreateInput, WorktreeRemoveInput };
