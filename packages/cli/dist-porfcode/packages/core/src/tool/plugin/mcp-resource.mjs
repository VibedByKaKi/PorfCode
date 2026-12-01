import * as McpResourceTools from "./mcp-resource.mjs";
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
import { Service, ResourceTemplate, Resource, ResourceContent } from '../../mcp/index.mjs';
import { Service as Service$1, invocation } from '../../permission.mjs';
import { MEDIA_MIMES } from '../read-filesystem.mjs';
import { fn, gen, mapError, orDie } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Struct, Array as ArraySchema, optionalKey, String } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Plugin = {
  id: "opencode.tools.mcp-resources",
  effect: fn("McpResourceTools.Plugin")(function* (ctx) {
    const mcp = yield* Service;
    const permission = yield* Service$1;
    yield* ctx.tool.transform((editor) => {
      editor.add({
        name: "list_mcp_resources",
        options: { namespace: "opencode", codemode: true },
        description: "List documents, records, and other data exposed by MCP servers. Use this when the user refers to something that is not a local file, such as a URI with a custom scheme, then load a match with read_mcp_resource. Each entry names the server to read it from. Templates are resources addressed by a parameter such as a record ID; fill in the uriTemplate placeholders before reading.",
        input: Struct({
          server: optionalKey(
            String.annotate({ description: "MCP server name as configured. Omit to list every server." })
          )
        }),
        output: Struct({
          resources: ArraySchema(Resource),
          templates: ArraySchema(ResourceTemplate)
        }),
        execute: (input, context) => gen(function* () {
          const servers = input.server === void 0 ? (yield* mcp.servers()).map((server) => server.name) : [input.server];
          yield* permission.assert({
            action: "opencode_list_mcp_resources",
            resources: servers,
            save: servers,
            metadata: {},
            ...invocation(context)
          });
          if (input.server === void 0) return { output: yield* mcp.resourceCatalog() };
          return { output: yield* mcp.resources({ server: input.server }) };
        }).pipe(mapError((error) => new ToolFailure({ message: error.message, error })))
      });
      editor.add({
        name: "read_mcp_resource",
        options: { namespace: "opencode", codemode: true },
        description: "Read one MCP resource by server and URI. Not for local files. Always return the full contents rather than slicing or filtering them; oversized output is truncated automatically and the full content is saved to a file you can read. Images and PDFs are shown to you directly.",
        input: Struct({
          server: String.annotate({
            description: "The server field of the discovered resource."
          }),
          uri: String.annotate({
            description: "Exact resource URI from discovery, an expanded uriTemplate, or the user."
          })
        }),
        output: ResourceContent,
        execute: (input, context) => gen(function* () {
          yield* permission.assert({
            action: "opencode_read_mcp_resource",
            resources: [`${input.server}:${input.uri}`],
            save: [`${input.server}:*`],
            metadata: { server: input.server, uri: input.uri },
            ...invocation(context)
          });
          const resource = yield* mcp.readResource(input);
          if (!resource)
            return yield* new ToolFailure({
              message: `MCP server "${input.server}" is not connected or does not expose resources`
            });
          return {
            output: resource,
            content: resource.contents.flatMap(
              (part) => part.type === "blob" && part.mimeType !== void 0 && MEDIA_MIMES.has(part.mimeType) ? [{ type: "file", uri: `data:${part.mimeType};base64,${part.blob}`, mime: part.mimeType }] : []
            )
          };
        }).pipe(
          mapError(
            (error) => error instanceof ToolFailure ? error : new ToolFailure({
              message: `Unable to read MCP resource ${input.server}:${input.uri}: ${error.message}`,
              error
            })
          )
        )
      });
    }).pipe(orDie);
  })
};

export { Plugin };
