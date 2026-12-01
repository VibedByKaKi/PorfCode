import * as SessionMessageUpdater from "./message-updater.mjs";
import { produce, castDraft } from '../../../../node_modules/.bun/immer@11.1.4/node_modules/immer/dist/immer.mjs';
import '../../../schema/src/session-event.mjs';
import { CompactionFailed, ID, Compaction, CompactionRunning, AssistantReasoning, ToolStateError, ToolStateCompleted, ToolStateRunning, AssistantTool, ToolStateStreaming, AssistantText, Assistant, Shell, Skill, Synthetic, System, LocationSwitched, ModelSelected, AgentSelected, Idle, AssistantContent } from '../../../schema/src/session-message.mjs';
import { pipe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Function.mjs';
import { makeUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/DateTime.mjs';
import { gen, void as void_, andThen } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { discriminatorsExhaustive, type } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Match.mjs';
import { decodeUnknownSync, Array as ArraySchema } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const decodeAssistantContent = decodeUnknownSync(ArraySchema(AssistantContent));
const projectTerminalSnapshot = (draft, event) => {
  if (event.data.snapshot || event.data.files)
    draft.snapshot = {
      ...draft.snapshot,
      end: event.data.snapshot,
      files: event.data.files ? Array.from(event.data.files) : void 0
    };
};
function update(adapter, event) {
  const created = makeUnsafe(event.created);
  const updateOwnedAssistant = (messageID, recipe) => gen(function* () {
    const assistant = yield* adapter.getAssistant(messageID);
    if (!assistant) return;
    yield* adapter.updateAssistant(produce(assistant, recipe));
  });
  const clearCurrentRetry = gen(function* () {
    const assistant = yield* adapter.getCurrentAssistant();
    if (!assistant?.retry) return;
    yield* adapter.updateAssistant(
      produce(assistant, (draft) => {
        draft.retry = void 0;
      })
    );
  });
  const idle = (outcome, error) => clearCurrentRetry.pipe(
    andThen(
      adapter.appendMessage(
        Idle.make({
          id: ID.fromEvent(event.id),
          type: "idle",
          outcome,
          error,
          metadata: event.metadata,
          time: { created }
        })
      )
    )
  );
  const project = pipe(
    type(),
    discriminatorsExhaustive("type")({
      "session.created": () => void_,
      "session.viewed": () => void_,
      "session.archived": () => void_,
      "session.unarchived": () => void_,
      "session.message.content.updated": (event2) => adapter.replaceAssistantParts(event2.data.messageID, decodeAssistantContent(event2.data.content)),
      "session.usage.recorded": () => void_,
      "session.agent.selected": (event2) => gen(function* () {
        const previous = event2.data.previous ?? (yield* adapter.getAgent());
        yield* adapter.appendMessage(
          AgentSelected.make({
            id: ID.fromEvent(event2.id),
            type: "agent-switched",
            metadata: event2.metadata,
            agent: event2.data.agent,
            previous,
            time: { created }
          })
        );
      }),
      "session.model.selected": (event2) => gen(function* () {
        const previous = event2.data.previous ?? (yield* adapter.getModel());
        yield* adapter.appendMessage(
          ModelSelected.make({
            id: ID.fromEvent(event2.id),
            type: "model-switched",
            metadata: event2.metadata,
            model: event2.data.model,
            previous,
            time: { created }
          })
        );
      }),
      "session.moved": (event2) => gen(function* () {
        yield* adapter.appendMessage(
          LocationSwitched.make({
            id: ID.fromEvent(event2.id),
            type: "location-switched",
            metadata: event2.metadata,
            location: event2.data.location,
            projectID: event2.data.projectID,
            subpath: event2.data.subpath,
            previous: yield* adapter.getLocation(),
            time: { created }
          })
        );
      }),
      "session.renamed": () => void_,
      "session.metadata.updated": () => void_,
      "session.permissions": () => void_,
      "session.deleted": () => void_,
      "session.forked": () => void_,
      "session.inbox.delivered": () => void_,
      "session.inbox.enqueued": () => void_,
      "session.inbox.cancelled": () => void_,
      "session.inbox.delivery.changed": () => void_,
      "session.execution.started": () => void_,
      "session.execution.succeeded": () => idle("succeeded"),
      "session.execution.failed": (event2) => idle("failed", event2.data.error),
      // Shutdown keeps the execution claim and the resumed drain continues the turn.
      "session.execution.interrupted": (event2) => event2.data.reason === "shutdown" ? clearCurrentRetry : idle("interrupted"),
      "session.instructions.updated": (event2) => {
        if (event2.data.text === void 0) return void_;
        return adapter.appendMessage(
          System.make({
            id: ID.fromEvent(event2.id),
            type: "system",
            text: event2.data.text,
            description: `Instructions updated: ${Object.keys(event2.data.delta).join(", ")}`,
            metadata: { ...event2.metadata, notice: "instructions", instructionSources: Object.keys(event2.data.delta) },
            time: { created }
          })
        );
      },
      "session.synthetic": (event2) => {
        return adapter.appendMessage(
          Synthetic.make({
            text: event2.data.text,
            description: event2.data.description,
            metadata: event2.data.metadata,
            id: ID.fromEvent(event2.id),
            type: "synthetic",
            time: { created }
          })
        );
      },
      "session.skill.activated": (event2) => {
        return adapter.appendMessage(
          Skill.make({
            id: ID.fromEvent(event2.id),
            type: "skill",
            skill: event2.data.id,
            name: event2.data.name,
            text: event2.data.text,
            metadata: event2.metadata,
            time: { created }
          })
        );
      },
      "session.shell.started": (event2) => {
        return adapter.appendMessage(
          Shell.make({
            id: ID.fromEvent(event2.id),
            type: "shell",
            metadata: event2.data.shell.metadata.background === true ? { ...event2.metadata, background: true } : event2.metadata,
            shellID: event2.data.shell.id,
            command: event2.data.shell.command,
            status: event2.data.shell.status,
            time: { created }
          })
        );
      },
      "session.shell.ended": (event2) => gen(function* () {
        const currentShell = yield* adapter.getShell(event2.data.shell.id);
        if (currentShell) {
          yield* adapter.updateShell(
            produce(currentShell, (draft) => {
              draft.status = event2.data.shell.status;
              draft.exit = event2.data.shell.exit;
              draft.output = event2.data.output;
              draft.time.completed = created;
            })
          );
        }
      }),
      "session.step.started": (event2) => gen(function* () {
        const existing = yield* adapter.getAssistant(event2.data.assistantMessageID);
        if (existing) {
          yield* adapter.updateAssistant(
            produce(existing, (draft) => {
              draft.agent = event2.data.agent;
              draft.model = castDraft(event2.data.model);
              draft.retry = void 0;
              draft.error = void 0;
              draft.finish = void 0;
              draft.rawFinish = void 0;
              draft.native = void 0;
              draft.time.created = makeUnsafe(event2.data.started);
              draft.time.firstToken = void 0;
              draft.time.streamed = void 0;
              draft.time.completed = void 0;
              if (event2.data.snapshot) draft.snapshot = { ...draft.snapshot, start: event2.data.snapshot };
            })
          );
          return;
        }
        const currentAssistant = yield* adapter.getCurrentAssistant();
        if (currentAssistant) {
          yield* adapter.updateAssistant(
            produce(currentAssistant, (draft) => {
              draft.retry = void 0;
              draft.time.completed = created;
            })
          );
        }
        yield* adapter.appendMessage(
          Assistant.make({
            id: event2.data.assistantMessageID,
            type: "assistant",
            agent: event2.data.agent,
            model: event2.data.model,
            metadata: event2.metadata,
            time: { created: makeUnsafe(event2.data.started) },
            content: [],
            snapshot: event2.data.snapshot ? { start: event2.data.snapshot } : void 0
          })
        );
      }),
      "session.step.first-token": (event2) => {
        return updateOwnedAssistant(event2.data.assistantMessageID, (draft) => {
          draft.time.firstToken = created;
        });
      },
      "session.step.streamed": (event2) => {
        return updateOwnedAssistant(event2.data.assistantMessageID, (draft) => {
          draft.time.streamed = created;
        });
      },
      "session.step.ended": (event2) => {
        return updateOwnedAssistant(event2.data.assistantMessageID, (draft) => {
          draft.time.completed = created;
          draft.finish = event2.data.finish;
          draft.rawFinish = event2.data.rawFinish;
          draft.native = castDraft(event2.data.native);
          draft.cost = event2.data.cost;
          draft.tokens = event2.data.tokens;
          projectTerminalSnapshot(draft, event2);
        });
      },
      "session.step.failed": (event2) => {
        return updateOwnedAssistant(event2.data.assistantMessageID, (draft) => {
          draft.time.completed = created;
          draft.finish = event2.data.finish ?? "error";
          draft.rawFinish = event2.data.rawFinish;
          draft.native = castDraft(event2.data.native);
          draft.error = castDraft(event2.data.error);
          draft.retry = void 0;
          if (event2.data.cost !== void 0 && event2.data.tokens !== void 0) {
            draft.cost = event2.data.cost;
            draft.tokens = castDraft(event2.data.tokens);
          }
          projectTerminalSnapshot(draft, event2);
        });
      },
      "session.text.started": (event2) => {
        return adapter.appendAssistantPart(
          event2.data.assistantMessageID,
          AssistantText.make({ type: "text", text: "" })
        );
      },
      "session.text.ended": (event2) => {
        return adapter.updateAssistantPart(event2.data.assistantMessageID, { type: "text" }, (match) => {
          match.text = event2.data.text;
          match.native = castDraft(event2.data.native);
        });
      },
      "session.tool.input.started": (event2) => {
        return adapter.appendAssistantPart(
          event2.data.assistantMessageID,
          AssistantTool.make({
            type: "tool",
            id: event2.data.id,
            name: event2.data.name,
            time: { created },
            state: ToolStateStreaming.make({ status: "streaming", input: "" })
          })
        );
      },
      "session.tool.input.ended": (event2) => {
        return adapter.updateAssistantPart(
          event2.data.assistantMessageID,
          { type: "tool", callID: event2.data.id },
          (match) => {
            if (match.state.status === "streaming") match.state.input = event2.data.text;
          }
        );
      },
      "session.tool.called": (event2) => {
        return adapter.updateAssistantPart(
          event2.data.assistantMessageID,
          { type: "tool", callID: event2.data.id },
          (match) => {
            match.executed = event2.data.executed;
            match.native = event2.data.native;
            match.time.ran = created;
            match.state = castDraft(
              ToolStateRunning.make({
                status: "running",
                input: event2.data.input,
                metadata: {}
              })
            );
          }
        );
      },
      // Terminal tool events are self-contained; projection is a direct copy and
      // never reaches into ephemeral progress history.
      "session.tool.success": (event2) => {
        return adapter.updateAssistantPart(
          event2.data.assistantMessageID,
          { type: "tool", callID: event2.data.id },
          (match) => {
            if (match.state.status === "running") {
              match.executed = event2.data.executed || match.executed === true;
              if (event2.data.native) match.native = { ...match.native, ...event2.data.native };
              match.time.completed = created;
              match.state = castDraft(
                ToolStateCompleted.make({
                  status: "completed",
                  input: match.state.input,
                  content: event2.data.content,
                  ...event2.data.metadata === void 0 ? {} : { metadata: event2.data.metadata }
                })
              );
            }
          }
        );
      },
      "session.tool.failed": (event2) => {
        return adapter.updateAssistantPart(
          event2.data.assistantMessageID,
          { type: "tool", callID: event2.data.id },
          (match) => {
            if (match.state.status === "streaming" || match.state.status === "running") {
              match.executed = event2.data.executed || match.executed === true;
              if (event2.data.native) match.native = { ...match.native, ...event2.data.native };
              match.time.completed = created;
              match.state = castDraft(
                ToolStateError.make({
                  status: "error",
                  error: event2.data.error,
                  input: typeof match.state.input === "string" ? {} : match.state.input,
                  ...event2.data.content === void 0 ? {} : { content: event2.data.content },
                  ...event2.data.metadata === void 0 ? {} : { metadata: event2.data.metadata }
                })
              );
            }
          }
        );
      },
      "session.reasoning.started": (event2) => {
        return adapter.appendAssistantPart(
          event2.data.assistantMessageID,
          AssistantReasoning.make({
            type: "reasoning",
            text: "",
            native: event2.data.native,
            time: { created }
          })
        );
      },
      "session.reasoning.ended": (event2) => {
        return adapter.updateAssistantPart(
          event2.data.assistantMessageID,
          { type: "reasoning", incompleteReasoning: true },
          (match) => {
            match.text = event2.data.text;
            match.time = { created: match.time?.created ?? created, completed: created };
            if (event2.data.native !== void 0) match.native = event2.data.native;
          }
        );
      },
      "session.retry.scheduled": (event2) => {
        return updateOwnedAssistant(event2.data.assistantMessageID, (draft) => {
          draft.retry = {
            attempt: event2.data.attempt,
            at: makeUnsafe(event2.data.at),
            error: castDraft(event2.data.error)
          };
        });
      },
      "session.compaction.started": (event2) => adapter.appendMessage(
        CompactionRunning.make({
          id: event2.data.inputID ?? ID.fromEvent(event2.id),
          type: "compaction",
          status: "running",
          metadata: event2.metadata,
          reason: event2.data.reason,
          summary: "",
          time: { created }
        })
      ),
      "session.compaction.ended": (event2) => gen(function* () {
        const current = yield* adapter.getCompaction();
        if (current?.status === "running") {
          yield* adapter.updateCompaction({
            ...current,
            status: "completed",
            metadata: event2.metadata ? { ...current.metadata, ...event2.metadata } : current.metadata,
            reason: event2.data.reason,
            model: event2.data.model,
            native: event2.data.native,
            summary: event2.data.text,
            cost: event2.data.cost,
            tokens: event2.data.tokens
          });
          return;
        }
        yield* adapter.appendMessage(
          Compaction.make({
            id: ID.fromEvent(event2.id),
            type: "compaction",
            status: "completed",
            metadata: event2.metadata,
            reason: event2.data.reason,
            model: event2.data.model,
            native: event2.data.native,
            summary: event2.data.text,
            cost: event2.data.cost,
            tokens: event2.data.tokens,
            time: { created }
          })
        );
      }),
      "session.compaction.failed": (event2) => gen(function* () {
        const current = yield* adapter.getCompaction();
        const failed = CompactionFailed.make({
          id: current?.id ?? event2.data.inputID ?? ID.fromEvent(event2.id),
          type: "compaction",
          status: "failed",
          metadata: current?.metadata ?? event2.metadata,
          reason: event2.data.reason,
          error: event2.data.error,
          cost: event2.data.cost,
          tokens: event2.data.tokens,
          time: current?.time ?? { created }
        });
        if (current?.status === "running") return yield* adapter.updateCompaction(failed);
        yield* adapter.appendMessage(failed);
      }),
      "session.revert.staged": () => void_,
      "session.revert.cleared": () => void_,
      "session.revert.committed": () => void_
    })
  );
  return project(event);
}

export { update };
