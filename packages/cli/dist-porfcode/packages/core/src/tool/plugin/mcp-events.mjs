import * as McpEventTools from "./mcp-events.mjs";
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
import { Service } from '../../mcp/index.mjs';
import { Service as Service$1, invocation } from '../../permission.mjs';
import { Struct, String, optional, Record, Unknown, Array as ArraySchema } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, gen, mapError, orDie } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const EventType = Struct({
  server: String,
  event: String,
  description: optional(String),
  args: optional(
    Record(String, Unknown).annotate({ description: "JSON Schema of the trigger's args" })
  ),
  data: optional(
    Record(String, Unknown).annotate({
      description: "JSON Schema of the data each event carries"
    })
  )
});
const Plugin = {
  id: "opencode.tools.mcp-events",
  effect: fn("McpEventTools.Plugin")(function* (ctx) {
    const mcp = yield* Service;
    const permission = yield* Service$1;
    yield* ctx.tool.transform((editor) => {
      editor.add({
        name: "list_mcp_events",
        options: { namespace: "opencode", codemode: true },
        description: "List the events an MCP server sends. Use one as an automation's event trigger.",
        input: Struct({
          server: String.annotate({ description: "MCP server name as configured" })
        }),
        output: Struct({ events: ArraySchema(EventType) }),
        execute: (input, context) => gen(function* () {
          yield* permission.assert({
            action: "opencode_list_mcp_events",
            resources: [input.server],
            save: [input.server],
            metadata: {},
            ...invocation(context)
          });
          const events = yield* mcp.events(input.server);
          if (!events)
            return yield* new ToolFailure({
              message: `MCP server "${input.server}" is not connected or sends no events`
            });
          const types = (yield* events.list()).filter((type) => type.delivery?.includes("push"));
          return {
            output: {
              events: types.map((type) => ({
                server: input.server,
                event: type.name,
                description: type.description,
                args: type.inputSchema,
                data: type.payloadSchema
              }))
            }
          };
        }).pipe(mapError((error) => new ToolFailure({ message: error.message, error })))
      });
    }).pipe(orDie);
  })
};

export { Plugin };
