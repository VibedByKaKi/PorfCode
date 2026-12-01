import * as McpTool from "./mcp.mjs";
import '../../../ai/src/decision.mjs';
import '../../../ai/src/embedding.mjs';
import '../../../ai/src/image.mjs';
import '../../../ai/src/route/media.mjs';
import '../../../ai/src/schema/ids.mjs';
import '../../../ai/src/schema/options.mjs';
import '../../../ai/src/schema/messages.mjs';
import '../../../ai/src/schema/events.mjs';
import { ToolFailure } from '../../../ai/src/schema/errors.mjs';
import '../../../ai/src/route/client.mjs';
import '../../../ai/src/utils/json.mjs';
import '../../../ai/src/protocols/shared.mjs';
import '../../../ai/src/speech.mjs';
import '../../../ai/src/transcription.mjs';
import '../../../ai/src/video.mjs';
import '../../../ai/src/ai.mjs';
import '../../../ai/src/route/executor.mjs';
import '../../../ai/src/media.mjs';
import '../../../ai/src/generation.mjs';
import '../../../ai/src/provider-error.mjs';
import { ToolsChanged } from '../../../schema/src/mcp-event.mjs';
import { makeLocationNode } from '../../../util/src/effect/app-node.mjs';
import { m as mimeTypesExports } from '../../../../_virtual/index6.mjs';
import { node as node$3, Service as Service$3 } from '../bus.mjs';
import { node as node$2, Service as Service$1 } from '../mcp/index.mjs';
import { isTextual } from '../mime.mjs';
import { node as node$4, Service as Service$4, invocation, BlockedError, CorrectedError } from '../permission.mjs';
import { node as node$1, Service as Service$2 } from '../tool.mjs';
import { node as node$5, Service as Service$5 } from '../tool-output.mjs';
import { MEDIA_MIMES } from './read-filesystem.mjs';
import { effectiveName, normalizedName } from './runtime.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, catchTags, forEach, mapError, forkScoped, fnUntraced } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { sliding, publish, subscribe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/PubSub.mjs';
import { runForEach, fromSubscription, debounce } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { await as await_ } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Fiber.mjs';
import { makeUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { getOrElse } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { Service as Service$6 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { decodeUnknownOption, fromJsonString, Unknown } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const decodeJson = decodeUnknownOption(fromJsonString(Unknown));
const namespace = (server) => normalizedName({ name: server });
const name = (server, tool) => effectiveName({ name: tool, options: { namespace: namespace(server) } });
class Service extends Service$6()("@opencode/McpTool") {
}
const layer = effect(
  Service,
  gen(function* () {
    const mcp = yield* Service$1;
    const tools = yield* Service$2;
    const bus = yield* Service$3;
    const permission = yield* Service$4;
    const toolOutput = yield* Service$5;
    const lock = makeUnsafe(1);
    let discovered = [];
    const initial = yield* lock.withPermit(
      gen(function* () {
        discovered = yield* mcp.tools();
        yield* tools.transform((editor) => {
          for (const tool of discovered) {
            editor.add({
              name: tool.name,
              options: { namespace: namespace(tool.server), codemode: tool.codemode !== false },
              description: tool.description ?? "",
              input: tool.inputSchema,
              output: tool.outputSchema ?? {},
              execute: (input, context) => gen(function* () {
                yield* permission.assert({
                  action: name(tool.server, tool.name),
                  resources: ["*"],
                  save: ["*"],
                  metadata: { input: input ?? {} },
                  ...invocation(context)
                });
                const result = yield* mcp.callTool({
                  server: tool.server,
                  name: tool.name,
                  args: input ?? {},
                  sessionID: context.sessionID
                }).pipe(
                  catchTags({
                    "MCP.NotFoundError": (error) => new ToolFailure({ message: `MCP server "${error.server}" is not available` }),
                    "MCP.ToolCallError": (error) => new ToolFailure({ message: error.message })
                  })
                );
                if (result.isError)
                  return yield* new ToolFailure({
                    message: result.content.flatMap((part) => part.type === "text" ? [part.text] : []).join("\n").trim() || "MCP tool returned an error"
                  });
                const content = yield* forEach(result.content, (part) => toContent(part, toolOutput));
                const text = content.flatMap((part) => part.type === "text" ? [part.text] : []).join("\n");
                const output = () => {
                  if (result.structured !== void 0) return result.structured;
                  if (text === "") return null;
                  if (tool.outputSchema === void 0 && (text.startsWith("{") || text.startsWith("[")))
                    return getOrElse(decodeJson(text), () => text);
                  return text;
                };
                return {
                  output: output(),
                  ...content.length === 0 ? {} : { content }
                };
              }).pipe(
                mapError((error) => {
                  if (error instanceof ToolFailure) return error;
                  if (error instanceof BlockedError)
                    return new ToolFailure({ message: error.message, error });
                  if (error instanceof CorrectedError)
                    return new ToolFailure({ message: error.feedback, error });
                  return new ToolFailure({ message: `Unable to execute ${name(tool.server, tool.name)}`, error });
                })
              )
            });
          }
        });
      })
    ).pipe(forkScoped);
    const reconcile = lock.withPermit(
      gen(function* () {
        discovered = yield* mcp.tools();
        yield* tools.reload();
      })
    );
    const changes = yield* sliding(1);
    yield* bus.subscribe(ToolsChanged).pipe(
      runForEach(() => publish(changes, void 0)),
      forkScoped({ startImmediately: true })
    );
    const updates = yield* subscribe(changes);
    yield* fromSubscription(updates).pipe(
      debounce("100 millis"),
      runForEach(() => reconcile),
      forkScoped({ startImmediately: true })
    );
    return Service.of({
      flush: gen(function* () {
        yield* await_(initial);
        yield* mcp.awaitStartup();
        const current = yield* mcp.tools();
        if (current.length !== discovered.length || current.some((tool, index) => tool !== discovered[index]))
          yield* reconcile;
      })
    });
  })
);
const toContent = fnUntraced(function* (part, toolOutput) {
  if (part.type === "text") return { type: "text", text: part.text };
  const mime = part.mimeType.split(";", 1)[0].trim().toLowerCase();
  if (MEDIA_MIMES.has(mime))
    return { type: "file", uri: `data:${part.mimeType};base64,${part.data}`, mime: part.mimeType };
  const bytes = Buffer.from(part.data, "base64");
  const label = part.uri ?? "content";
  if (isTextual(mime))
    return { type: "text", text: `[Resource ${label} (${part.mimeType})]
${bytes.toString("utf8")}` };
  const ext = mimeTypesExports.extension(mime);
  const file = yield* toolOutput.save(bytes, ext ? `.${ext}` : "");
  return {
    type: "text",
    text: `[Binary resource ${label} (${part.mimeType}, ${bytes.byteLength} bytes) saved to ${file}]`
  };
});
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1, node$2, node$3, node$4, node$5]
});

export { Service, layer, name, namespace, node };
