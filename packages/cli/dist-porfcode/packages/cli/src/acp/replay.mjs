import * as ACPReplay from "./replay.mjs";
import { classify } from './client.mjs';
import { replay } from './compaction.mjs';
import { partsToContentChunks } from './content.mjs';
import { withCompletedDiffs } from './permission.mjs';
import { reasoningMessageID } from './translate.mjs';
import { pendingToolCall, errorToolUpdate, runningToolUpdate, completedToolUpdate } from './tool.mjs';
import { paginate, runForEach } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { forEach, flatMap, catch as catch_, map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { fromNullishOr } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

function history(client, connection, attached, capabilities) {
  return paginate(
    void 0,
    (cursor) => (cursor ? client.message.list({ sessionID: attached.id, limit: 200, cursor }) : client.message.list({ sessionID: attached.id, limit: 200, order: "asc" })).pipe(
      catch_(classify),
      map((page) => [page.data, fromNullishOr(page.cursor.next)])
    )
  ).pipe(
    runForEach(
      (message) => forEach(
        updates(message, attached.cwd, capabilities),
        (update) => withCompletedDiffs(update, completedSource(message, update), attached.cwd).pipe(
          flatMap((enriched) => connection.sessionUpdate({ sessionId: attached.id, update: enriched }))
        ),
        { discard: true }
      )
    )
  );
}
function updates(message, cwd, capabilities) {
  if (message.type === "user")
    return [
      { sessionUpdate: "user_message_chunk", messageId: message.id, content: { type: "text", text: message.text } },
      ...partsToContentChunks(
        (message.files ?? []).map((file) => ({
          type: "file",
          url: file.source.type === "uri" ? file.source.uri : `data:${file.mime};base64,${file.data}`,
          filename: file.name,
          mime: file.mime
        }))
      ).map((chunk) => ({ sessionUpdate: "user_message_chunk", messageId: message.id, ...chunk }))
    ];
  if (message.type === "compaction") {
    const update = replay(message, capabilities.compaction);
    return update ? [update] : [];
  }
  if (message.type !== "assistant") return [];
  const reasoning = message.content.filter((part) => part.type === "reasoning");
  return message.content.flatMap((part) => {
    if (part.type === "text")
      return [
        { sessionUpdate: "agent_message_chunk", messageId: message.id, content: { type: "text", text: part.text } }
      ];
    if (part.type === "reasoning")
      return [
        {
          sessionUpdate: "agent_thought_chunk",
          messageId: reasoningMessageID(message.id, reasoning.indexOf(part)),
          content: { type: "text", text: part.text }
        }
      ];
    const call = {
      sessionUpdate: "tool_call",
      ...pendingToolCall({
        toolCallId: part.id,
        toolName: part.name,
        state: { input: part.state.status === "streaming" ? {} : part.state.input },
        cwd
      })
    };
    switch (part.state.status) {
      case "completed":
        return [
          call,
          {
            sessionUpdate: "tool_call_update",
            ...completedToolUpdate({
              toolCallId: part.id,
              toolName: part.name,
              input: part.state.input,
              metadata: part.state.metadata,
              content: part.state.content,
              cwd
            })
          }
        ];
      case "running":
        return [
          call,
          {
            sessionUpdate: "tool_call_update",
            ...runningToolUpdate({ toolCallId: part.id, toolName: part.name, state: { input: part.state.input }, cwd })
          }
        ];
      case "error":
        return [
          call,
          {
            sessionUpdate: "tool_call_update",
            ...errorToolUpdate({
              toolCallId: part.id,
              toolName: part.name,
              input: part.state.input,
              metadata: part.state.metadata,
              content: part.state.content,
              error: part.state.error.message,
              cwd
            })
          }
        ];
      case "streaming":
        return [call];
    }
  });
}
function completedSource(message, update) {
  if (message.type !== "assistant" || update.sessionUpdate !== "tool_call_update") return void 0;
  const part = message.content.find((item) => item.type === "tool" && item.id === update.toolCallId);
  if (part?.type !== "tool" || part.state.status !== "completed") return void 0;
  return { toolName: part.name, input: part.state.input, metadata: part.state.metadata };
}

export { history, updates };
