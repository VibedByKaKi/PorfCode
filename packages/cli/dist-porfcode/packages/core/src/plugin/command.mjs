import * as CommandPlugin from "./command.mjs";
import { define } from '../../../plugin/src/effect/plugin.mjs';
import { Service as Service$2 } from '../bus.mjs';
import { parseArguments } from '../command.mjs';
import { Service } from '../location.mjs';
import { Service as Service$1, PromptsChanged } from '../mcp/index.mjs';
import PROMPT_INITIALIZE from './command/initialize.txt.mjs';
import PROMPT_REVIEW from './command/review.txt.mjs';
import { fn, tap, sync, andThen, forkScoped, asVoid, gen, fail, mapError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { runForEach } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';

const Plugin = define({
  id: "opencode.command",
  effect: fn(function* (ctx) {
    const location$1 = yield* Service;
    const mcp = yield* Service$1;
    const bus = yield* Service$2;
    const loaded = { prompts: [] };
    yield* bus.subscribe(PromptsChanged).pipe(
      runForEach(
        () => mcp.prompts().pipe(
          tap((prompts) => sync(() => loaded.prompts = prompts)),
          andThen(ctx.command.reload())
        )
      ),
      forkScoped({ startImmediately: true })
    );
    loaded.prompts = yield* mcp.prompts();
    yield* ctx.command.transform((editor) => {
      for (const [name, description, template] of [
        ["init", "guided AGENTS.md setup", PROMPT_INITIALIZE],
        ["review", "review changes [commit|branch|pr], defaults to uncommitted", PROMPT_REVIEW]
      ]) {
        editor.add({
          name,
          description,
          execute: (input) => ctx.session.prompt({
            ...input.prompt,
            sessionID: input.sessionID,
            text: append(template.replace("${path}", location$1.project.directory), input.prompt.text),
            delivery: input.delivery
          }).pipe(asVoid)
        });
      }
      for (const prompt of loaded.prompts) {
        const name = mcpCommandName(prompt.server, prompt.name);
        const declared = prompt.arguments ?? [];
        editor.add({
          name,
          description: prompt.description,
          execute: (input) => gen(function* () {
            const args = parseArguments(input.prompt.text);
            const missing = declared.filter((argument, index) => argument.required && args[index] === void 0);
            if (missing.length > 0)
              return yield* fail(
                new Error(
                  `/${name} needs ${missing.map((argument) => argument.name).join(", ")}. Usage: /${name} ${declared.map((argument) => argument.required ? `<${argument.name}>` : `[${argument.name}]`).join(" ")}`
                )
              );
            const result = yield* mcp.prompt({
              server: prompt.server,
              name: prompt.name,
              // Optional arguments the user left out are omitted, not sent as empty strings.
              args: Object.fromEntries(
                declared.flatMap((argument, index) => {
                  const value = args[index];
                  return value === void 0 ? [] : [[argument.name, value]];
                })
              )
            }).pipe(
              mapError(
                (error) => new Error(`MCP prompt ${prompt.server}:${prompt.name} failed: ${error.message}`)
              )
            );
            if (!result) return yield* fail(new Error(`MCP prompt not found: ${prompt.server}:${prompt.name}`));
            yield* ctx.session.prompt({
              ...input.prompt,
              sessionID: input.sessionID,
              text: result.messages.map((message) => promptMessageText(message.content)).join("\n").trim(),
              delivery: input.delivery
            });
          }).pipe(asVoid)
        });
      }
    });
  })
});
function append(template, input) {
  const value = input.trim();
  if (template.includes("$ARGUMENTS")) return template.replaceAll("$ARGUMENTS", () => value);
  return [template, value].filter(Boolean).join("\n\n");
}
function promptMessageText(content) {
  if (content.type === "text") return content.text;
  if (content.type === "resource" && "text" in content.resource) return content.resource.text;
  return "";
}
function mcpCommandName(server, prompt) {
  return `${sanitize(server)}:${sanitize(prompt)}`;
}
function sanitize(value) {
  return value.replace(/[^a-zA-Z0-9_-]/g, "_");
}

export { Plugin };
