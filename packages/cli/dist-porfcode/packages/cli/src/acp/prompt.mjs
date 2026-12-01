import * as ACPPrompt from "./prompt.mjs";
import { ID } from '../../../schema/src/session-message.mjs';
import { access, constants } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { builtinCommands } from './catalog.mjs';
import { promptContentToParts, linkReference } from './content.mjs';
import { InvalidRequestError } from './error.mjs';
import { fnUntraced, forEach, succeed, tryPromise, as, orElseSucceed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const prepare = fnUntraced(function* (catalog, content) {
  if (content.some((block) => block.type === "image" && !block.data && !block.uri)) {
    return yield* new InvalidRequestError({ message: "image content has no data or uri", field: "prompt" });
  }
  const parts = yield* forEach(promptContentToParts(content), referenceUnreadableFile, {
    concurrency: "unbounded"
  });
  const visible = parts.filter((part) => part.type !== "text" || !part.synthetic && !part.ignored);
  const text = visible.flatMap((part) => part.type === "text" ? [part.text] : []).join("\n");
  const slash = detectSlashCommand(text);
  const id = ID.create();
  return {
    start: slash && builtinCommands.get(slash.name)?.start === "compaction" ? { type: "compaction", id } : { type: "input", id },
    text,
    files: visible.flatMap((part) => part.type === "file" ? [{ uri: part.url, name: part.filename }] : []),
    synthetic: parts.flatMap((part) => part.type === "text" && part.synthetic ? [part.text] : []),
    slash,
    command: slash ? catalog.commands.find((item) => item.name === slash.name) : void 0,
    skills: catalog.skills.flatMap((skill) => skill.id === slash?.name ? [{ id: skill.id }] : [])
  };
});
function referenceUnreadableFile(part) {
  if (part.type !== "file" || !part.url.startsWith("file://")) return succeed(part);
  return tryPromise(() => access(fileURLToPath(part.url), constants.R_OK)).pipe(
    as(part),
    orElseSucceed(() => linkReference(part.filename, part.url))
  );
}
function detectSlashCommand(text) {
  const value = text.trim();
  if (!value.startsWith("/")) return void 0;
  const [name, ...rest] = value.slice(1).split(/\s+/);
  if (!name) return void 0;
  return { name, args: rest.join(" ").trim() };
}

export { prepare };
