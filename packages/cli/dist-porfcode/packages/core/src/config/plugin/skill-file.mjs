import * as SkillFile from "./skill-file.mjs";
import path__default from 'path';
import { isRecord } from '../../../../util/src/record.mjs';
import { parseOption } from '../markdown.mjs';
import { AbsolutePath } from '../../../../schema/src/schema.mjs';
import { Name, ID } from '../../skill.mjs';
import { isFailure } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';
import { decodeUnknownResult } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaParser.mjs';
import { Struct, Unknown, optional, String } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Frontmatter = Struct({
  name: String.pipe(optional),
  description: String.pipe(optional),
  metadata: Unknown.pipe(optional),
  "disable-model-invocation": Unknown.pipe(optional)
});
const decodeFrontmatter = decodeUnknownResult(Frontmatter);
const metadataBoolean = (metadata, key) => {
  if (!isRecord(metadata)) return void 0;
  return booleanValue(metadata[key]);
};
const booleanValue = (value) => {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value === 1 ? true : value === 0 ? false : void 0;
  if (typeof value !== "string") return void 0;
  const normalized = value.trim().toLowerCase();
  if (["true", "yes", "on", "1"].includes(normalized)) return true;
  if (["false", "no", "off", "0"].includes(normalized)) return false;
  return void 0;
};
function parse(directory, filepath, content) {
  const markdown = parseOption(content);
  if (!markdown) return { _tag: "Skipped", reason: "markdown" };
  const decoded = decodeFrontmatter(markdown.data);
  if (isFailure(decoded)) return { _tag: "Skipped", reason: "frontmatter", issue: decoded.failure };
  const frontmatter = decoded.success;
  const id = path__default.dirname(filepath) === directory && path__default.basename(filepath) !== "SKILL.md" ? path__default.basename(filepath, ".md") : path__default.basename(path__default.dirname(filepath));
  const opencodeAutoinvoke = metadataBoolean(frontmatter.metadata, "opencode/autoinvoke");
  const disableModelInvocation = booleanValue(frontmatter["disable-model-invocation"]);
  const autoinvoke = opencodeAutoinvoke ?? (disableModelInvocation ? false : void 0);
  return {
    _tag: "Parsed",
    skill: {
      id: ID.make(id),
      name: Name.make(frontmatter.name ?? id),
      ...frontmatter.description === void 0 ? {} : { description: frontmatter.description },
      ...autoinvoke === void 0 ? {} : { autoinvoke },
      path: AbsolutePath.make(filepath),
      content: markdown.content
    }
  };
}

export { parse };
